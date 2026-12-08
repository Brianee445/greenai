// supabase/functions/v1-agent-run/index.ts
//
// Agent loop: Gemini function-calling with server-side tools, streamed to the
// client as server-sent events. Requires a signed-in user.
//
//   POST { task, tools?, context? }            -> starts a run (costs one chat message)
//   POST { runId, approval: {approved, draft?}} -> resumes a run paused for approval
//
// Events (one JSON object per `data:` line):
//   run {runId} | plan {steps} | step {id,tool,title,status,detail}
//   approval {approval} | draft {draft} | sources {items} | text {text}
//   done | error {message}
//
// Secrets: GEMINI_API_KEY, SB_URL, SB_SERVICE_ROLE_KEY (same names as the other functions).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.74.0';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const SB_URL = Deno.env.get('SB_URL') ?? '';
const SB_SERVICE_ROLE_KEY = Deno.env.get('SB_SERVICE_ROLE_KEY') ?? '';
const supabase = createClient(SB_URL, SB_SERVICE_ROLE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*', // tighten to your domain in production
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODEL_MAP: Record<string, string> = {
  'gx-1.5': 'gemini-2.5-flash',
  'gx-2.0': 'gemini-3.5-flash',
  'gx-3.0': 'gemini-3.1-flash-lite',
};
const modelForPlan = (slug: string) => MODEL_MAP[slug === 'free' ? 'gx-1.5' : 'gx-2.0'];

const MAX_ITERATIONS = 8;
const MAX_TASK_CHARS = 4000;
const MAX_CONTEXT_CHARS = 1500;

// ── Types ────────────────────────────────────────────────────────────────
type Json = Record<string, unknown>;
type Send = (event: Json) => void;
interface Part { text?: string; functionCall?: { name: string; args?: Json }; functionResponse?: { name: string; response: Json }; [k: string]: unknown }
interface Content { role: 'user' | 'model'; parts: Part[] }
interface Call { name: string; args: Json }
interface Source { title: string; url: string }
interface Pending { call: Call; approvalId: string; responses: Part[]; remaining: Call[] }

class UserFacingError extends Error {}

// ── Tools ────────────────────────────────────────────────────────────────
const TOOL_IDS = ['web', 'scholar', 'memory', 'draft'];

function toolDeclarations(enabled: Set<string>) {
  const fns: Json[] = [
    {
      name: 'set_plan',
      description: 'Announce a short plan (2-6 steps) before doing the work. Call this first for any task with more than one step.',
      parameters: {
        type: 'OBJECT',
        properties: {
          steps: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: { title: { type: 'STRING' }, tool: { type: 'STRING', enum: TOOL_IDS } },
              required: ['title', 'tool'],
            },
          },
        },
        required: ['steps'],
      },
    },
    { name: 'get_memory', description: 'Read what is saved about the user: project topic, department, supervisor style, writing style and notes.' },
    {
      name: 'save_memory',
      description: 'Save a durable fact the user told you (not guesses). Use field "note" for anything that is not one of the named fields.',
      parameters: {
        type: 'OBJECT',
        properties: {
          field: { type: 'STRING', enum: ['project_topic', 'department', 'supervisor_style', 'writing_style', 'note'] },
          value: { type: 'STRING' },
        },
        required: ['field', 'value'],
      },
    },
    {
      name: 'draft_message',
      description: 'Prepare an email or chat message for the user to review. The user must approve it first. It is only SAVED as a draft for the user to copy; it is never sent.',
      parameters: {
        type: 'OBJECT',
        properties: {
          channel: { type: 'STRING', enum: ['email', 'whatsapp'] },
          to: { type: 'STRING' },
          subject: { type: 'STRING' },
          body: { type: 'STRING' },
        },
        required: ['channel', 'to', 'body'],
      },
    },
  ];
  if (enabled.has('search')) {
    fns.push({
      name: 'web_search',
      description: 'Search the web or academic sources. Returns a grounded summary; source links are attached automatically.',
      parameters: {
        type: 'OBJECT',
        properties: {
          query: { type: 'STRING' },
          kind: { type: 'STRING', enum: ['web', 'scholar'] },
        },
        required: ['query'],
      },
    });
  }
  return [{ functionDeclarations: fns }];
}

// ── Gemini ───────────────────────────────────────────────────────────────
async function gemini(model: string, body: Json): Promise<Json> {
  if (!GEMINI_API_KEY) throw new UserFacingError('The AI service is not configured.');
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: JSON.stringify(body),
    });
  } catch (e) {
    console.error('Gemini network error', e);
    throw new UserFacingError('Could not reach the AI service. Please try again.');
  }
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    console.error('Gemini error', res.status, JSON.stringify(detail).slice(0, 500));
    if (res.status === 429) throw new UserFacingError('The AI service is busy. Try again in a moment.');
    if (res.status >= 500 || res.status === 403) throw new UserFacingError('The AI service is unavailable right now.');
    throw new UserFacingError('The AI service rejected the request.');
  }
  const data = (await res.json()) as Json;
  const block = (data.promptFeedback as Json | undefined)?.blockReason;
  if (block) throw new UserFacingError('That request was blocked by the safety filters. Try rephrasing it.');
  return data;
}

async function webSearch(query: string, kind: string, model: string): Promise<{ summary: string; sources: Source[] }> {
  const prompt =
    kind === 'scholar'
      ? `Find recent peer-reviewed academic papers on: ${query}\nFor each paper give the title, authors, journal, year and a one-sentence finding. Only include papers supported by the search results.`
      : query;
  const data = await gemini(model, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
  });
  const cand = (data.candidates as Json[] | undefined)?.[0];
  const parts = ((cand?.content as Json | undefined)?.parts as Part[] | undefined) ?? [];
  const summary = parts.map((p) => p.text ?? '').join('').trim();
  const chunks = (((cand?.groundingMetadata as Json | undefined)?.groundingChunks as Json[] | undefined) ?? []);
  const sources: Source[] = [];
  for (const c of chunks) {
    const web = c.web as { uri?: string; title?: string } | undefined;
    if (web?.uri) sources.push({ title: web.title || web.uri, url: web.uri });
  }
  if (!summary) throw new Error('No results came back.');
  return { summary, sources };
}

// ── Helpers ──────────────────────────────────────────────────────────────
const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const json = (body: Json, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

async function authUser(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  return error || !data.user ? null : data.user;
}

async function getPlanSlug(userId: string): Promise<{ slug: string; allowed: boolean }> {
  const { data: sub } = await supabase.rpc('get_current_plan', { p_user_id: userId }).maybeSingle();
  let plan = sub as { slug: string; daily_chat_limit: number } | null;
  if (!plan) {
    const { data: free } = await supabase.from('plans').select('*').eq('slug', 'free').single();
    plan = free as { slug: string; daily_chat_limit: number } | null;
  }
  if (!plan) return { slug: 'free', allowed: true };
  if (plan.daily_chat_limit === -1) return { slug: plan.slug, allowed: true };
  const { data: used } = await supabase.rpc('get_daily_chat_usage', {
    p_user_id: userId,
    p_date: new Date().toISOString().split('T')[0],
  });
  return { slug: plan.slug, allowed: (used ?? 0) < plan.daily_chat_limit };
}

async function recordRun(userId: string) {
  await supabase.from('usage_logs').insert({ user_id: userId, action: 'chat_message', metadata: { agent: true } });
  await supabase.rpc('increment_chat_usage', { p_user_id: userId, p_date: new Date().toISOString().split('T')[0] });
}

function systemPrompt(memoryText: string, context: string): string {
  return `You are Green AI's agent, helping a university student with academic work. Today is ${new Date().toISOString().split('T')[0]}.

How to work:
- For any task with more than one step, call set_plan first (2-6 short steps), then do the steps with tools.
- Use web_search for facts, papers and current information. Never invent papers, authors, DOIs or links. Only state what the search results support.
- Use get_memory when the user's project, supervisor or writing style matters. Use save_memory only for facts the user clearly stated.
- To write an email or message, call draft_message. The user reviews it before it is saved. You cannot send anything.
- NOT connected yet: Gmail, Google Docs/Drive, Calendar, Zotero, Notion, WhatsApp sending. If the task needs them, do the part you can (research, drafting text) and say plainly what you could not do. Never claim you read an inbox, edited a document, sent a message or set a reminder.
- Finish with a short plain-text answer: what you did, the result, and anything the user must do themselves. No markdown symbols such as asterisks or hashes. Do not paste source links; they are shown separately.

Saved about the user:
${memoryText}
${context ? `\nProject status from the app:\n${context}\n` : ''}`;
}

async function loadMemory(userId: string): Promise<string> {
  const { data } = await supabase.from('user_memory').select('*').eq('user_id', userId).maybeSingle();
  if (!data) return '(nothing saved yet)';
  const m = data as Json;
  const lines = [
    m.project_topic && `Project topic: ${m.project_topic}`,
    m.department && `Department: ${m.department}`,
    m.supervisor_style && `Supervisor style: ${m.supervisor_style}`,
    m.writing_style && `Writing style: ${m.writing_style}`,
    ...(((m.notes as string[]) ?? []).slice(-20).map((n) => `Note: ${n}`)),
  ].filter(Boolean);
  return lines.length ? lines.join('\n') : '(nothing saved yet)';
}

// ── Run engine ───────────────────────────────────────────────────────────
interface RunState {
  runId: string;
  userId: string;
  model: string;
  enabled: Set<string>;
  contents: Content[];
  sources: Source[];
  stepSeq: number;
}

async function persist(state: RunState, patch: Json) {
  await supabase
    .from('agent_runs')
    .update({ contents: state.contents, updated_at: new Date().toISOString(), ...patch })
    .eq('id', state.runId);
}

/** Execute calls in order. Returns the function responses, or a Pending if one needs approval. */
async function processCalls(
  state: RunState,
  send: Send,
  calls: Call[],
  responses: Part[],
): Promise<Pending | null> {
  for (let i = 0; i < calls.length; i++) {
    const call = calls[i];
    const args = call.args ?? {};
    const respond = (response: Json) => responses.push({ functionResponse: { name: call.name, response } });
    const stepId = `s${++state.stepSeq}`;

    switch (call.name) {
      case 'set_plan': {
        const raw = Array.isArray(args.steps) ? (args.steps as Json[]) : [];
        const steps = raw.slice(0, 6).map((s, n) => ({
          id: `p${n + 1}`,
          title: str(s.title, 80) || `Step ${n + 1}`,
          tool: TOOL_IDS.includes(str(s.tool, 20)) ? str(s.tool, 20) : 'web',
        }));
        send({ type: 'plan', steps });
        respond({ ok: true });
        break;
      }
      case 'web_search': {
        const query = str(args.query, 300);
        const kind = args.kind === 'scholar' ? 'scholar' : 'web';
        const tool = kind === 'scholar' ? 'scholar' : 'web';
        const title = kind === 'scholar' ? 'Find sources' : 'Search the web';
        send({ type: 'step', id: stepId, tool, title, status: 'running', detail: `${kind === 'scholar' ? 'Scholar' : 'Web'} search · running` });
        try {
          if (!state.enabled.has('search')) throw new Error('Search is turned off.');
          const result = await webSearch(query, kind, state.model);
          for (const s of result.sources) if (!state.sources.some((x) => x.url === s.url)) state.sources.push(s);
          // Send as soon as found so sources survive an approval pause (state is rebuilt on resume).
          send({ type: 'sources', items: state.sources.slice(0, 12) });
          send({ type: 'step', id: stepId, tool, title, status: 'done', detail: `${kind === 'scholar' ? 'Scholar' : 'Web'} search · ${result.sources.length} sources` });
          respond({ summary: result.summary, source_count: result.sources.length });
        } catch (e) {
          console.error('web_search failed', e);
          send({ type: 'step', id: stepId, tool, title, status: 'error', detail: 'Search failed' });
          respond({ error: 'The search failed. Tell the user you could not complete it.' });
        }
        break;
      }
      case 'get_memory': {
        send({ type: 'step', id: stepId, tool: 'memory', title: 'Check memory', status: 'running', detail: 'Memory · reading' });
        respond({ memory: await loadMemory(state.userId) });
        send({ type: 'step', id: stepId, tool: 'memory', title: 'Check memory', status: 'done', detail: 'Memory · read' });
        break;
      }
      case 'save_memory': {
        const field = str(args.field, 30);
        const value = str(args.value, 500).trim();
        send({ type: 'step', id: stepId, tool: 'memory', title: 'Save to memory', status: 'running', detail: 'Memory · saving' });
        const allowed = ['project_topic', 'department', 'supervisor_style', 'writing_style', 'note'];
        if (!allowed.includes(field) || !value) {
          send({ type: 'step', id: stepId, tool: 'memory', title: 'Save to memory', status: 'error', detail: 'Memory · nothing saved' });
          respond({ error: 'Invalid field or empty value.' });
          break;
        }
        const { data: row } = await supabase.from('user_memory').select('notes').eq('user_id', state.userId).maybeSingle();
        const update: Json = { user_id: state.userId, updated_at: new Date().toISOString() };
        if (field === 'note') update.notes = [...(((row?.notes as string[]) ?? []).slice(-49)), value];
        else update[field] = value;
        const { error } = await supabase.from('user_memory').upsert(update);
        if (error) console.error('save_memory failed', error);
        send({ type: 'step', id: stepId, tool: 'memory', title: 'Save to memory', status: error ? 'error' : 'done', detail: error ? 'Memory · failed' : 'Memory · saved' });
        respond(error ? { error: 'Could not save.' } : { saved: true });
        break;
      }
      case 'draft_message': {
        // Needs approval: pause the run here.
        const approvalId = crypto.randomUUID();
        const channel = args.channel === 'whatsapp' ? 'message' : 'email';
        send({ type: 'step', id: stepId, tool: 'draft', title: 'Draft message', status: 'waiting', detail: 'Waiting for your approval' });
        send({
          type: 'approval',
          approval: {
            id: approvalId,
            title: 'Approve before I continue',
            summary: `Save a draft ${channel} to ${str(args.to, 120) || 'recipient'}${args.subject ? `: "${str(args.subject, 120)}"` : ''}. Nothing will be sent.`,
            draft: str(args.body, 6000),
          },
        });
        return { call: { name: call.name, args: { ...args, _stepId: stepId } }, approvalId, responses, remaining: calls.slice(i + 1) };
      }
      default:
        respond({ error: `Unknown tool ${call.name}` });
    }
  }
  return null;
}

async function resolveApproval(
  state: RunState,
  send: Send,
  pending: Pending,
  decision: { approved: boolean; draft?: string },
): Promise<Pending | null> {
  const { call } = pending;
  const stepId = str(call.args._stepId, 20);
  const responses = pending.responses;
  if (decision.approved) {
    const body = decision.draft !== undefined ? str(decision.draft, 6000) : str(call.args.body, 6000);
    send({
      type: 'draft',
      draft: { channel: call.args.channel === 'whatsapp' ? 'whatsapp' : 'email', to: str(call.args.to, 200), subject: str(call.args.subject, 200), body },
    });
    send({ type: 'step', id: stepId, tool: 'draft', title: 'Draft message', status: 'done', detail: 'Draft saved · not sent' });
    responses.push({ functionResponse: { name: call.name, response: { saved_as_draft: true, note: 'Saved for the user to copy. Nothing was sent; no email or messaging app is connected.' } } });
  } else {
    send({ type: 'step', id: stepId, tool: 'draft', title: 'Draft message', status: 'error', detail: 'Declined' });
    responses.push({ functionResponse: { name: call.name, response: { declined: true, note: 'The user declined the draft. Do not retry; ask what they would like changed.' } } });
  }
  return processCalls(state, send, pending.remaining, responses);
}

/** Model loop until final text, an approval pause, or the iteration cap. */
async function loop(state: RunState, send: Send, system: string): Promise<void> {
  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const data = await gemini(state.model, {
      systemInstruction: { parts: [{ text: system }] },
      contents: state.contents,
      tools: toolDeclarations(state.enabled),
      toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
      generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
    });
    const cand = (data.candidates as Json[] | undefined)?.[0];
    const content = cand?.content as Content | undefined;
    const parts = content?.parts ?? [];
    if (cand?.finishReason === 'SAFETY') throw new UserFacingError('The response was blocked by the safety filters. Try rephrasing.');

    const calls: Call[] = parts
      .filter((p) => p.functionCall)
      .map((p) => ({ name: p.functionCall!.name, args: (p.functionCall!.args ?? {}) as Json }));

    if (calls.length === 0) {
      const text = parts.map((p) => p.text ?? '').join('').trim();
      if (!text) throw new UserFacingError('The agent returned an empty answer. Please try again.');
      state.contents.push({ role: 'model', parts: [{ text }] });
      send({ type: 'text', text });
      await persist(state, { status: 'done', pending: null, result_text: text });
      send({ type: 'done' });
      return;
    }

    // Keep the model turn verbatim (preserves any thought signatures).
    state.contents.push({ role: 'model', parts });
    const responses: Part[] = [];
    const pending = await processCalls(state, send, calls, responses);
    if (pending) {
      await persist(state, { status: 'awaiting_approval', pending });
      return; // stream ends; the client resumes with the user's decision
    }
    state.contents.push({ role: 'user', parts: responses });
  }
  throw new UserFacingError('I hit my step limit before finishing. Try a smaller task.');
}

// ── HTTP handler ─────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const user = await authUser(req);
  if (!user) return json({ error: 'Please sign in to use the agent.' }, 401);

  let body: Json;
  try {
    body = (await req.json()) as Json;
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }

  const enabled = new Set<string>(
    Array.isArray(body.tools) ? (body.tools as unknown[]).filter((t): t is string => typeof t === 'string').slice(0, 20) : ['search'],
  );
  const runId = str(body.runId, 60);
  const approval = body.approval as { approved?: unknown; draft?: unknown } | undefined;

  // Validate and load before opening the stream so errors are plain JSON.
  let state: RunState;
  let pending: Pending | null = null;
  let system = '';
  let decision: { approved: boolean; draft?: string } | null = null;

  const plan = await getPlanSlug(user.id);
  const model = modelForPlan(plan.slug);

  if (runId) {
    if (!approval || typeof approval.approved !== 'boolean') return json({ error: 'Missing approval decision.' }, 400);
    const { data: run } = await supabase
      .from('agent_runs')
      .select('*')
      .eq('id', runId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!run) return json({ error: 'Run not found.' }, 404);
    if (run.status !== 'awaiting_approval' || !run.pending) return json({ error: 'This run is not waiting for approval.' }, 409);
    // Claim the run so a double-click cannot resume it twice.
    const { data: claimed } = await supabase
      .from('agent_runs')
      .update({ status: 'running', pending: null, updated_at: new Date().toISOString() })
      .eq('id', runId)
      .eq('status', 'awaiting_approval')
      .select('id');
    if (!claimed?.length) return json({ error: 'This run was already resumed.' }, 409);
    pending = run.pending as Pending;
    decision = { approved: approval.approved, draft: typeof approval.draft === 'string' ? approval.draft : undefined };
    state = { runId, userId: user.id, model, enabled, contents: run.contents as Content[], sources: [], stepSeq: 100, };
    system = systemPrompt(await loadMemory(user.id), '');
  } else {
    const task = str(body.task, MAX_TASK_CHARS).trim();
    if (!task) return json({ error: 'Tell me what to do first.' }, 400);
    if (!plan.allowed) return json({ error: "You've used all your daily messages. Upgrade for more." }, 429);
    const context = str((body.context as Json | undefined)?.project, MAX_CONTEXT_CHARS);
    const { data: created, error } = await supabase
      .from('agent_runs')
      .insert({ user_id: user.id, task, contents: [{ role: 'user', parts: [{ text: task }] }] })
      .select('id')
      .single();
    if (error || !created) {
      console.error('create run failed', error);
      return json({ error: 'Could not start the run.' }, 500);
    }
    await recordRun(user.id).catch((e) => console.error('recordRun failed', e));
    state = { runId: created.id as string, userId: user.id, model, enabled, contents: [{ role: 'user', parts: [{ text: task }] }], sources: [], stepSeq: 0 };
    system = systemPrompt(await loadMemory(user.id), context);
  }

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const send: Send = (event) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          open = false;
        }
      };
      try {
        send({ type: 'run', runId: state.runId });
        if (pending && decision) {
          const again = await resolveApproval(state, send, pending, decision);
          if (again) {
            await persist(state, { status: 'awaiting_approval', pending: again });
            return;
          }
          state.contents.push({ role: 'user', parts: pending.responses });
        }
        await loop(state, send, system);
      } catch (e) {
        const message = e instanceof UserFacingError ? e.message : 'Something went wrong running that task.';
        if (!(e instanceof UserFacingError)) console.error('agent run failed', e);
        send({ type: 'error', message });
        await persist(state, { status: 'error', pending: null, error: message }).catch(() => {});
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { ...corsHeaders, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
  });
});
