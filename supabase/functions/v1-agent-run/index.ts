// supabase/functions/v1-agent-run/index.ts
//
// Green AI agent. Every message goes straight to Gemini and the answer is
// streamed back token by token. Tools are available but only used when the
// request needs them (search, image, drafts, memory on request).
//
//   POST { message, history?, attachments?, tools?, context? }  -> new turn (costs one chat message)
//   POST { runId, approval: {approved, draft?} }                -> resume a turn paused for approval
//
// Events (one JSON object per `data:` line):
//   run {runId} | delta {text} | plan {steps} | step {id,tool,title,status,detail}
//   approval {approval} | draft {draft} | image {url} | sources {items} | done | error {message}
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
const modelForPlan = (slug: string, pref?: string) => MODEL_MAP[slug === 'free' || pref === 'fast' ? 'gx-1.5' : 'gx-2.0'];

const MAX_ITERATIONS = 8;
const MAX_MESSAGE_CHARS = 8000;
const MAX_HISTORY_MESSAGES = 20;
const MAX_HISTORY_MSG_CHARS = 6000;
const MAX_HISTORY_TOTAL_CHARS = 40000;
const MAX_ATTACHMENT_TEXT_CHARS = 30000;
const MAX_IMAGES = 3;
const MAX_IMAGE_BASE64_CHARS = 5_500_000; // ~4 MB

// ── Types ────────────────────────────────────────────────────────────────
type Json = Record<string, unknown>;
type Send = (event: Json) => void;
interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  functionCall?: { name: string; args?: Json };
  functionResponse?: { name: string; response: Json };
  [k: string]: unknown;
}
interface Content { role: 'user' | 'model'; parts: Part[] }
interface Call { name: string; args: Json }
interface Source { title: string; url: string }
interface Pending { call: Call; approvalId: string; responses: Part[]; remaining: Call[] }

class UserFacingError extends Error {}

// ── Tools ────────────────────────────────────────────────────────────────
const TOOL_IDS = ['web', 'scholar', 'memory', 'draft', 'image'];

function toolDeclarations(enabled: Set<string>) {
  const fns: Json[] = [
    {
      name: 'set_plan',
      description: 'Show the user a short plan (2-6 steps). Only for tasks that genuinely need several distinct steps, such as research, then writing, then drafting a message. Never for ordinary questions.',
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
    ...(enabled.has('nomemory') ? [] : [{
      name: 'get_memory',
      description: 'Read what the user saved in their Memory page (project topic, department, supervisor style, writing style, notes) and their project progress. Call ONLY when the user asks what you know or remember about them, or asks you to use their saved details.',
    },
    {
      name: 'save_memory',
      description: 'Save a fact to the user\'s Memory. Call ONLY when the user asks you to remember something. Use field "note" for anything that is not a named field.',
      parameters: {
        type: 'OBJECT',
        properties: {
          field: { type: 'STRING', enum: ['project_topic', 'department', 'supervisor_style', 'writing_style', 'note'] },
          value: { type: 'STRING' },
        },
        required: ['field', 'value'],
      },
    }]),
    {
      name: 'draft_message',
      description: 'Prepare an email or Telegram message for the user to review. The user must approve it first. It is only SAVED as a draft for the user to copy; it is never sent.',
      parameters: {
        type: 'OBJECT',
        properties: {
          channel: { type: 'STRING', enum: ['email', 'telegram'] },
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
      description: 'Search the web or academic sources for current facts, news, prices, papers or anything that needs sources. Returns a grounded summary; source links are attached automatically.',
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
  if (enabled.has('image')) {
    fns.push({
      name: 'generate_image',
      description: 'Create an image (diagram, illustration, visual) from a description. The image is shown to the user automatically.',
      parameters: {
        type: 'OBJECT',
        properties: { prompt: { type: 'STRING' } },
        required: ['prompt'],
      },
    });
  }
  return [{ functionDeclarations: fns }];
}

// ── Gemini ───────────────────────────────────────────────────────────────
async function geminiFetch(path: string, body: Json): Promise<Response> {
  if (!GEMINI_API_KEY) throw new UserFacingError('The AI service is not configured.');
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${path}`, {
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
    if (res.status === 429) throw new UserFacingError('Green is getting a lot of traffic right now. Wait a few seconds and try again.');
    if (res.status >= 500 || res.status === 403) throw new UserFacingError('The AI service is unavailable right now.');
    throw new UserFacingError('The AI service rejected the request.');
  }
  return res;
}

const blockedMessage = 'That request was blocked by the safety filters. Try rephrasing it.';

/** One streamed model turn. Calls onText for every text token; returns the collected parts. */
async function geminiStream(
  model: string,
  body: Json,
  onText: (t: string) => void,
): Promise<{ parts: Part[]; finishReason: string }> {
  const res = await geminiFetch(`${model}:streamGenerateContent?alt=sse`, body);
  if (!res.body) throw new UserFacingError('The AI service returned no data.');

  const parts: Part[] = [];
  let finishReason = '';

  const addPart = (p: Part) => {
    const last = parts[parts.length - 1];
    const onlyText = (x: Part) => Object.keys(x).length === 1 && typeof x.text === 'string';
    if (last && onlyText(last) && onlyText(p)) last.text += p.text as string;
    else parts.push({ ...p });
  };

  const handle = (chunk: string) => {
    for (const line of chunk.split('\n')) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let j: Json;
      try {
        j = JSON.parse(payload) as Json;
      } catch {
        continue;
      }
      if ((j.promptFeedback as Json | undefined)?.blockReason) throw new UserFacingError(blockedMessage);
      const cand = (j.candidates as Json[] | undefined)?.[0];
      if (cand?.finishReason) finishReason = String(cand.finishReason);
      for (const p of (((cand?.content as Json | undefined)?.parts as Part[] | undefined) ?? [])) {
        if (p.thought) continue;
        if (typeof p.text === 'string' && p.text) onText(p.text);
        addPart(p);
      }
    }
  };

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      handle(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 2);
    }
  }
  if (buffer.trim()) handle(buffer);
  return { parts, finishReason };
}

async function webSearch(query: string, kind: string, model: string): Promise<{ summary: string; sources: Source[] }> {
  const prompt =
    kind === 'scholar'
      ? `Find recent peer-reviewed academic papers on: ${query}\nFor each paper give the title, authors, journal, year and a one-sentence finding. Only include papers supported by the search results.`
      : query;
  const res = await geminiFetch(`${model}:generateContent`, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
  });
  const data = (await res.json()) as Json;
  if ((data.promptFeedback as Json | undefined)?.blockReason) throw new UserFacingError(blockedMessage);
  const cand = (data.candidates as Json[] | undefined)?.[0];
  const parts = ((cand?.content as Json | undefined)?.parts as Part[] | undefined) ?? [];
  const summary = parts.map((p) => p.text ?? '').join('').trim();
  const chunks = ((cand?.groundingMetadata as Json | undefined)?.groundingChunks as Json[] | undefined) ?? [];
  const sources: Source[] = [];
  for (const c of chunks) {
    const web = c.web as { uri?: string; title?: string } | undefined;
    if (web?.uri) sources.push({ title: web.title || web.uri, url: web.uri });
  }
  if (!summary) throw new Error('No results came back.');
  return { summary, sources };
}

/** Uses the existing generate-image function, which stores the image and returns a permanent URL. */
async function createImage(prompt: string): Promise<string> {
  const res = await fetch(`${SB_URL}/functions/v1/generate-image`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SB_SERVICE_ROLE_KEY}`, apikey: SB_SERVICE_ROLE_KEY },
    body: JSON.stringify({ prompt }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || data.error) throw new Error(data.error || `generate-image returned ${res.status}`);
  if (!data.url) throw new Error('The image was not stored, so it cannot be shown after a refresh.');
  return data.url;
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

function systemPrompt(): string {
  return `You are Green AI, a capable, friendly assistant for students and anyone who needs help. Today is ${new Date().toISOString().split('T')[0]}.

Answer the user's message directly, the way a good conversation partner would, using the conversation so far for context.

You can work in several ways depending on what the user needs: everyday conversation and emotional support (warm, patient, no lecturing), explaining and teaching, academic writing help, research with sources, drafting messages, and creating images.

Rules:
- Answer straight from your own knowledge for ordinary questions, explanations, writing, maths and chat. Do not call a tool unless the request needs one.
- Use web_search only for current facts, news, prices, or when the user asks for sources or papers. Never invent papers, authors, DOIs or links; only state what search results support.
- Use get_memory only if the user asks what you know or remember about them, or asks you to use their saved details. Use save_memory only if the user asks you to remember something.
- Call set_plan first only for tasks with several distinct steps (for example research, then writing, then a drafted message). Skip it otherwise.
- draft_message prepares an email or Telegram message. The user approves it first, and it is only saved as a draft. It is never sent.
- generate_image creates an image from a description.
- Not connected yet: Gmail, Google Docs and Drive, Calendar, Zotero, Notion and sending on Telegram. If a request needs them, say so plainly and do whatever part you can. Never claim to have read an inbox, edited a document, sent a message or set a reminder.
- Write in clear, natural language. Use short lists or **bold** only when they help. Put code in fenced blocks. Do not paste raw source links, because sources are shown separately.`;
}

async function loadMemory(userId: string, project: string): Promise<string> {
  const { data } = await supabase.from('user_memory').select('*').eq('user_id', userId).maybeSingle();
  const m = (data ?? {}) as Json;
  const lines = [
    m.project_topic && `Project topic: ${m.project_topic}`,
    m.department && `Department: ${m.department}`,
    m.supervisor_style && `Supervisor style: ${m.supervisor_style}`,
    m.writing_style && `Writing style: ${m.writing_style}`,
    ...(((m.notes as string[]) ?? []).slice(-20).map((n) => `Note: ${n}`)),
    project && `Project progress: ${project}`,
  ].filter(Boolean);
  return lines.length ? lines.join('\n') : '(nothing saved yet)';
}

// ── Request parsing ──────────────────────────────────────────────────────
interface HistoryItem { role: 'user' | 'model'; text: string }

function sanitizeHistory(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const items: HistoryItem[] = [];
  for (const r of raw.slice(-MAX_HISTORY_MESSAGES)) {
    const o = r as Json;
    const text = str(o?.text, MAX_HISTORY_MSG_CHARS).trim();
    if (!text) continue;
    const role = o.role === 'model' ? 'model' : 'user';
    const last = items[items.length - 1];
    if (last && last.role === role) last.text += `\n\n${text}`; // keep roles alternating
    else items.push({ role, text });
  }
  // Keep the newest messages within the total budget
  let total = 0;
  const kept: HistoryItem[] = [];
  for (let i = items.length - 1; i >= 0; i--) {
    total += items[i].text.length;
    if (total > MAX_HISTORY_TOTAL_CHARS) break;
    kept.unshift(items[i]);
  }
  while (kept.length && kept[0].role !== 'user') kept.shift(); // must start with a user turn
  return kept;
}

function buildUserParts(message: string, rawAttachments: unknown): Part[] {
  let text = message;
  const images: Part[] = [];
  if (Array.isArray(rawAttachments)) {
    for (const a of rawAttachments.slice(0, 6)) {
      const o = a as Json;
      const name = str(o.name, 120) || 'file';
      if (o.kind === 'text') {
        const body = str(o.text, MAX_ATTACHMENT_TEXT_CHARS);
        if (body) text += `\n\n[Attached file: ${name}]\n${body}`;
      } else if (o.kind === 'image' && images.length < MAX_IMAGES) {
        const mime = str(o.mime, 40);
        const data = str(o.data, MAX_IMAGE_BASE64_CHARS + 1);
        if (/^image\/(png|jpeg|webp|gif)$/.test(mime) && data && data.length <= MAX_IMAGE_BASE64_CHARS) {
          images.push({ inlineData: { mimeType: mime, data } });
        }
      }
    }
  }
  if (!text.trim()) text = 'Please look at the attached file.';
  return [{ text }, ...images];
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
  project: string;
  emittedText: boolean;
  needSeparator: boolean;
}

/** Stored copy without image payloads (they can be megabytes). */
function persistable(contents: Content[]): Content[] {
  return contents.map((c) => ({
    ...c,
    parts: c.parts.map((p) => (p.inlineData ? { text: '[an image was attached]' } : p)),
  }));
}

async function persist(state: RunState, patch: Json) {
  await supabase
    .from('agent_runs')
    .update({ contents: persistable(state.contents), updated_at: new Date().toISOString(), ...patch })
    .eq('id', state.runId);
}

/** Execute calls in order. Returns a Pending if one needs approval, else null (responses filled in). */
async function processCalls(state: RunState, send: Send, calls: Call[], responses: Part[]): Promise<Pending | null> {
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
        const label = kind === 'scholar' ? 'Scholar' : 'Web';
        send({ type: 'step', id: stepId, tool, title, status: 'running', detail: `${label} search · running` });
        try {
          if (!state.enabled.has('search')) throw new Error('Search is turned off.');
          const result = await webSearch(query, kind, state.model);
          for (const s of result.sources) if (!state.sources.some((x) => x.url === s.url)) state.sources.push(s);
          send({ type: 'sources', items: state.sources.slice(0, 12) });
          send({ type: 'step', id: stepId, tool, title, status: 'done', detail: `${label} search · ${result.sources.length} sources` });
          respond({ summary: result.summary, source_count: result.sources.length });
        } catch (e) {
          console.error('web_search failed', e);
          send({ type: 'step', id: stepId, tool, title, status: 'error', detail: 'Search failed' });
          respond({ error: 'The search failed. Tell the user you could not complete it.' });
        }
        break;
      }
      case 'generate_image': {
        const prompt = str(args.prompt, 1000);
        send({ type: 'step', id: stepId, tool: 'image', title: 'Create image', status: 'running', detail: 'Image · generating' });
        try {
          if (!state.enabled.has('image')) throw new Error('Image generation is turned off.');
          const url = await createImage(prompt);
          send({ type: 'image', url });
          send({ type: 'step', id: stepId, tool: 'image', title: 'Create image', status: 'done', detail: 'Image · ready' });
          respond({ ok: true, note: 'The image is already shown to the user.' });
        } catch (e) {
          console.error('generate_image failed', e);
          send({ type: 'step', id: stepId, tool: 'image', title: 'Create image', status: 'error', detail: 'Image failed' });
          respond({ error: 'Image generation failed. Tell the user.' });
        }
        break;
      }
      case 'get_memory': {
        send({ type: 'step', id: stepId, tool: 'memory', title: 'Check memory', status: 'running', detail: 'Memory · reading' });
        respond({ memory: await loadMemory(state.userId, state.project) });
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
        const channel = args.channel === 'telegram' ? 'Telegram message' : 'email';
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
      draft: {
        channel: call.args.channel === 'telegram' ? 'telegram' : 'email',
        to: str(call.args.to, 200),
        subject: str(call.args.subject, 200),
        body,
      },
    });
    send({ type: 'step', id: stepId, tool: 'draft', title: 'Draft message', status: 'done', detail: 'Draft saved · not sent' });
    responses.push({ functionResponse: { name: call.name, response: { saved_as_draft: true, note: 'Saved for the user to copy. Nothing was sent; no email or messaging app is connected.' } } });
  } else {
    send({ type: 'step', id: stepId, tool: 'draft', title: 'Draft message', status: 'error', detail: 'Declined' });
    responses.push({ functionResponse: { name: call.name, response: { declined: true, note: 'The user declined the draft. Do not retry; ask what they would like changed.' } } });
  }
  return processCalls(state, send, pending.remaining, responses);
}

/** Model loop until the final answer, an approval pause, or the iteration cap. */
async function loop(state: RunState, send: Send): Promise<void> {
  const system = systemPrompt();
  let retried = false;

  const onText = (t: string) => {
    if (state.needSeparator) {
      send({ type: 'delta', text: '\n\n' });
      state.needSeparator = false;
    }
    state.emittedText = true;
    send({ type: 'delta', text: t });
  };

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const { parts, finishReason } = await geminiStream(
      state.model,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: state.contents,
        tools: toolDeclarations(state.enabled),
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        generationConfig: { temperature: 0.7, maxOutputTokens: 8192 },
      },
      onText,
    );

    if (parts.length === 0) {
      if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') throw new UserFacingError(blockedMessage);
      if (!retried) {
        retried = true; // occasional empty / malformed-call turn: try once more
        continue;
      }
      throw new UserFacingError('The agent returned an empty answer. Please try again.');
    }

    const calls: Call[] = parts
      .filter((p) => p.functionCall)
      .map((p) => ({ name: p.functionCall!.name, args: (p.functionCall!.args ?? {}) as Json }));

    if (calls.length === 0) {
      state.contents.push({ role: 'model', parts });
      await persist(state, {
        status: 'done',
        pending: null,
        result_text: parts.map((p) => p.text ?? '').join('').trim().slice(0, 20000),
      });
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
    if (state.emittedText) state.needSeparator = true;
  }
  throw new UserFacingError('I hit my step limit before finishing. Try a smaller task.');
}

// ── HTTP handler ─────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const user = await authUser(req);
  if (!user) return json({ error: 'Please sign in to chat with Green AI.' }, 401);

  let body: Json;
  try {
    body = (await req.json()) as Json;
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }

  const enabled = new Set<string>(
    Array.isArray(body.tools) ? (body.tools as unknown[]).filter((t): t is string => typeof t === 'string').slice(0, 20) : ['search', 'image'],
  );
  if (body.memory === false) enabled.add('nomemory');
  const runId = str(body.runId, 60);
  const approval = body.approval as { approved?: unknown; draft?: unknown } | undefined;
  const project = str((body.context as Json | undefined)?.project, 1500);

  let state: RunState;
  let pending: Pending | null = null;
  let decision: { approved: boolean; draft?: string } | null = null;

  const plan = await getPlanSlug(user.id);
  const model = modelForPlan(plan.slug, str(body.model, 10));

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
    state = {
      runId, userId: user.id, model, enabled, contents: run.contents as Content[], sources: [],
      stepSeq: 100, project: '', emittedText: false, needSeparator: false,
    };
  } else {
    let message = str(body.message ?? body.task, MAX_MESSAGE_CHARS).trim();
    const hasAttachments = Array.isArray(body.attachments) && body.attachments.length > 0;
    if (!message && !hasAttachments) return json({ error: 'Type a message first.' }, 400);
    if (!plan.allowed) return json({ error: "You've used all your daily messages. Upgrade for more." }, 429);

    const history = sanitizeHistory(body.history);
    // A trailing user turn (an earlier message that never got a reply) is folded into this one
    // so the roles keep alternating.
    if (history.length && history[history.length - 1].role === 'user') {
      message = `${history.pop()!.text}\n\n${message}`.trim();
    }
    const userParts = buildUserParts(message, body.attachments);
    const contents: Content[] = history.map((h) => ({ role: h.role, parts: [{ text: h.text }] }));
    contents.push({ role: 'user', parts: userParts });

    const { data: created, error } = await supabase
      .from('agent_runs')
      .insert({ user_id: user.id, task: (message || 'Attachment').slice(0, 500), contents: persistable(contents) })
      .select('id')
      .single();
    if (error || !created) {
      console.error('create run failed', error);
      return json({ error: 'Could not start the run.' }, 500);
    }
    await recordRun(user.id).catch((e) => console.error('recordRun failed', e));
    state = {
      runId: created.id as string, userId: user.id, model, enabled, contents, sources: [],
      stepSeq: 0, project, emittedText: false, needSeparator: false,
    };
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
        await loop(state, send);
      } catch (e) {
        const message = e instanceof UserFacingError ? e.message : 'Something went wrong. Please try again.';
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
