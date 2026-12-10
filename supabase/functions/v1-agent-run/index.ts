// supabase/functions/v1-agent-run/index.ts
//
// Green AI agent. Every message goes straight to the model (Gemini first,
// NVIDIA Nemotron as the fallback) and the answer is streamed back token by token. Tools are available but only used when the
// request needs them (search, image, drafts, memory on request).
//
//   POST { message, history?, attachments?, tools?, context? }  -> new turn (costs one chat message)
//   POST { runId, approval: {approved, draft?} }                -> resume a turn paused for approval
//
// Events (one JSON object per `data:` line):
//   run {runId} | delta {text} | plan {steps} | step {id,tool,title,status,detail}
//   approval {approval} | draft {draft} | image {url} | sources {items} | done | error {message}
//
// Secrets: SB_URL, SB_SERVICE_ROLE_KEY (same names as the other functions), plus
//   NVIDIA_API_KEY            required for the default provider
//   TAVILY_API_KEY            web search (without it, search is unavailable on NVIDIA)
//   (NVIDIA models are listed in the NVIDIA_MODELS array in this file)
//   NVIDIA_VISION_MODEL       optional, used only when the user attaches an image
//   NVIDIA_THINKING           optional, "on" lets paid, non-"fast" turns reason before answering
//   GEMINI_API_KEY            tried first when set; NVIDIA takes over if Gemini is rate limited or down
//   LLM_PROVIDER              optional, "nvidia" tries NVIDIA first instead

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.74.0';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const NVIDIA_API_KEY = Deno.env.get('NVIDIA_API_KEY') ?? '';
const NVIDIA_BASE_URL = (Deno.env.get('NVIDIA_BASE_URL') ?? 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '');
// Tried in order; a model that NVIDIA has retired (404/410) is skipped. Add or reorder here.
const NVIDIA_MODELS: string[] = [
  'nvidia/nemotron-3.5-lightning-30b-a3b',
];
const deadModels = new Set<string>(); // retired models seen by this instance
const NVIDIA_VISION_MODEL = Deno.env.get('NVIDIA_VISION_MODEL') ?? '';
const NVIDIA_THINKING = (Deno.env.get('NVIDIA_THINKING') ?? 'off').toLowerCase() === 'on';
const TAVILY_API_KEY = Deno.env.get('TAVILY_API_KEY') ?? '';

type Provider = 'gemini' | 'nvidia';
// Gemini first, NVIDIA as the fallback (LLM_PROVIDER=nvidia flips the order). Providers without a key are skipped.
const PROVIDER_ORDER: Provider[] = ((Deno.env.get('LLM_PROVIDER') ?? '').toLowerCase() === 'nvidia'
  ? ['nvidia', 'gemini']
  : ['gemini', 'nvidia']
).filter((p) => (p === 'gemini' ? GEMINI_API_KEY : NVIDIA_API_KEY)) as Provider[];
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
const MAX_HISTORY_MSG_CHARS = 70000; // artifacts live in message text, so keep them whole
const MAX_HISTORY_TOTAL_CHARS = 160000;
const MAX_ATTACHMENT_TEXT_CHARS = 60000;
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
class ModelGoneError extends UserFacingError {}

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

async function runSearch(state: RunState, query: string, kind: string): Promise<{ summary: string; sources: Source[] }> {
  if (state.provider === 'gemini') {
    try {
      return await webSearch(query, kind, state.model); // Google's built-in grounding
    } catch (e) {
      if (!TAVILY_API_KEY) throw e;
      console.warn('Gemini search failed, using Tavily', e instanceof Error ? e.message : e);
    }
  }
  return tavilySearch(query, kind);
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

// ── NVIDIA (OpenAI-compatible chat completions) ─────────────────────────
type OAIMessage = Json;

/** Gemini-style declarations -> OpenAI tools (JSON-schema types are lowercase). */
function lowerTypes(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(lowerTypes);
  if (v && typeof v === 'object') {
    const out: Json = {};
    for (const [k, val] of Object.entries(v as Json)) out[k] = k === 'type' && typeof val === 'string' ? val.toLowerCase() : lowerTypes(val);
    return out;
  }
  return v;
}
function openAiTools(enabled: Set<string>): Json[] {
  const decl = (toolDeclarations(enabled)[0] as { functionDeclarations: Json[] }).functionDeclarations;
  return decl.map((d) => ({
    type: 'function',
    function: {
      name: d.name,
      description: d.description,
      parameters: d.parameters ? lowerTypes(d.parameters) : { type: 'object', properties: {} },
    },
  }));
}

/** Internal contents (Gemini-shaped, stored in agent_runs) -> OpenAI messages. */
function toOpenAiMessages(system: string, contents: Content[], vision: boolean): OAIMessage[] {
  const msgs: OAIMessage[] = [{ role: 'system', content: system }];
  let lastIds: string[] = [];
  contents.forEach((c, ci) => {
    if (c.role === 'model') {
      const text = c.parts.map((p) => p.text ?? '').join('');
      const calls = c.parts.filter((p) => p.functionCall);
      const msg: OAIMessage = { role: 'assistant', content: text };
      lastIds = calls.map((_, k) => `call_${ci}_${k}`);
      if (calls.length) {
        msg.tool_calls = calls.map((p, k) => ({
          id: lastIds[k],
          type: 'function',
          function: { name: p.functionCall!.name, arguments: JSON.stringify(p.functionCall!.args ?? {}) },
        }));
      }
      msgs.push(msg);
      return;
    }
    const resps = c.parts.filter((p) => p.functionResponse);
    if (resps.length) {
      resps.forEach((p, k) =>
        msgs.push({ role: 'tool', tool_call_id: lastIds[k] ?? `call_${ci - 1}_${k}`, content: JSON.stringify(p.functionResponse!.response) }),
      );
      return;
    }
    const text = c.parts.map((p) => p.text ?? '').join('');
    const images = c.parts.filter((p) => p.inlineData);
    if (images.length && vision) {
      msgs.push({
        role: 'user',
        content: [
          { type: 'text', text: text || 'Please look at the attached image.' },
          ...images.map((p) => ({ type: 'image_url', image_url: { url: `data:${p.inlineData!.mimeType};base64,${p.inlineData!.data}` } })),
        ],
      });
    } else {
      const note = images.length ? '\n\n[An image was attached, but this model cannot view images. Tell the user you cannot see it.]' : '';
      msgs.push({ role: 'user', content: (text + note).trim() || '.' });
    }
  });
  return msgs;
}

async function nvidiaFetch(body: Json): Promise<Response> {
  if (!NVIDIA_API_KEY) throw new UserFacingError('The AI service is not configured.');
  const call = async (b: Json) => {
    try {
      return await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${NVIDIA_API_KEY}`, Accept: 'text/event-stream' },
        body: JSON.stringify(b),
      });
    } catch (e) {
      console.error('NVIDIA network error', e);
      throw new UserFacingError('Could not reach the AI service. Please try again.');
    }
  };
  let res = await call(body);
  if (res.status === 400 && body.chat_template_kwargs) {
    // Some models reject the thinking switch. Retry once without it.
    const { chat_template_kwargs: _drop, ...rest } = body;
    res = await call(rest);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('NVIDIA error', res.status, detail.slice(0, 500));
    if (res.status === 429) throw new UserFacingError('Green is getting a lot of traffic right now. Wait a few seconds and try again.');
    if (res.status === 401 || res.status === 403) throw new UserFacingError('The AI service is not configured correctly.');
    if (res.status === 404 || res.status === 410) throw new ModelGoneError('The AI model is unavailable right now.');
    if (res.status >= 500) throw new UserFacingError('The AI service is unavailable right now.');
    throw new UserFacingError('The AI service rejected the request.');
  }
  return res;
}

/** Drops <think>...</think> blocks if the model puts reasoning inline. */
function makeThinkFilter(emit: (t: string) => void) {
  let inThink = false;
  let buf = '';
  const OPEN = '<think>';
  const CLOSE = '</think>';
  const partial = (text: string, tag: string) => {
    for (let n = Math.min(tag.length - 1, text.length); n > 0; n--) if (tag.startsWith(text.slice(-n))) return n;
    return 0;
  };
  return {
    push(chunk: string) {
      buf += chunk;
      for (;;) {
        if (inThink) {
          const i = buf.indexOf(CLOSE);
          if (i === -1) { buf = buf.slice(-(CLOSE.length - 1)); return; }
          buf = buf.slice(i + CLOSE.length).replace(/^\s+/, '');
          inThink = false;
          continue;
        }
        const i = buf.indexOf(OPEN);
        const stray = buf.indexOf(CLOSE);
        if (stray !== -1 && (i === -1 || stray < i)) { // closing tag with no opener: drop just the tag
          if (stray > 0) emit(buf.slice(0, stray));
          buf = buf.slice(stray + CLOSE.length).replace(/^\s+/, '');
          continue;
        }
        if (i !== -1) {
          if (i > 0) emit(buf.slice(0, i));
          buf = buf.slice(i + OPEN.length);
          inThink = true;
          continue;
        }
        const hold = Math.max(partial(buf, OPEN), partial(buf, CLOSE));
        if (buf.length > hold) emit(buf.slice(0, buf.length - hold));
        buf = buf.slice(buf.length - hold);
        return;
      }
    },
    end() {
      if (!inThink && buf) emit(buf);
      buf = '';
    },
  };
}

/** One streamed model turn from NVIDIA. Same return shape as geminiStream. */
async function nvidiaStream(
  state: { think: boolean; enabled: Set<string>; contents: Content[] },
  system: string,
  onText: (t: string) => void,
): Promise<{ parts: Part[]; finishReason: string }> {
  const needsVision = state.contents.some((c) => c.parts.some((p) => p.inlineData));
  const vision = needsVision && Boolean(NVIDIA_VISION_MODEL);
  const body: Json = {
    model: vision ? NVIDIA_VISION_MODEL : '',
    messages: toOpenAiMessages(system, state.contents, vision),
    tools: openAiTools(state.enabled),
    tool_choice: 'auto',
    stream: true,
    max_tokens: 16384,
    temperature: state.think ? 1.0 : 0.7,
    top_p: 0.95,
    chat_template_kwargs: state.think ? { enable_thinking: true, low_effort: true } : { enable_thinking: false },
  };
  let res: Response | null = null;
  if (vision) {
    res = await nvidiaFetch(body);
  } else {
    const candidates = NVIDIA_MODELS.filter((m) => !deadModels.has(m));
    for (const m of candidates.length ? candidates : NVIDIA_MODELS) {
      try {
        res = await nvidiaFetch({ ...body, model: m });
        break;
      } catch (e) {
        if (!(e instanceof ModelGoneError)) throw e;
        console.error('NVIDIA model retired, trying the next one:', m);
        deadModels.add(m);
      }
    }
  }
  if (!res) throw new UserFacingError('The AI model is unavailable right now.');
  if (!res.body) throw new UserFacingError('The AI service returned no data.');

  let text = '';
  let finishReason = '';
  const calls = new Map<number, { name: string; args: string }>();
  const filter = makeThinkFilter((t) => {
    text += t;
    onText(t);
  });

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
      const choice = (j.choices as Json[] | undefined)?.[0];
      if (!choice) continue;
      if (choice.finish_reason) finishReason = String(choice.finish_reason);
      const delta = (choice.delta as Json | undefined) ?? {};
      if (typeof delta.content === 'string' && delta.content) filter.push(delta.content);
      for (const tc of ((delta.tool_calls as Json[] | undefined) ?? [])) {
        const idx = typeof tc.index === 'number' ? tc.index : 0;
        const cur = calls.get(idx) ?? { name: '', args: '' };
        const fn = (tc.function as Json | undefined) ?? {};
        if (typeof fn.name === 'string') cur.name += fn.name;
        if (typeof fn.arguments === 'string') cur.args += fn.arguments;
        calls.set(idx, cur);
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
  filter.end();

  const parts: Part[] = [];
  if (text.trim()) parts.push({ text });
  for (const [, c] of [...calls.entries()].sort((a, b) => a[0] - b[0])) {
    if (!c.name) continue;
    let args: Json = {};
    try {
      args = c.args.trim() ? (JSON.parse(c.args) as Json) : {};
    } catch {
      console.error('Bad tool arguments from model', c.name, c.args.slice(0, 200));
    }
    parts.push({ functionCall: { name: c.name, args } });
  }
  return { parts, finishReason: finishReason === 'content_filter' ? 'SAFETY' : finishReason };
}

/** Web search through Tavily. */
const SCHOLAR_DOMAINS = [
  'scholar.google.com', 'pubmed.ncbi.nlm.nih.gov', 'ncbi.nlm.nih.gov', 'arxiv.org', 'semanticscholar.org',
  'sciencedirect.com', 'nature.com', 'springer.com', 'jstor.org', 'wiley.com', 'tandfonline.com', 'researchgate.net',
];
async function tavilySearch(query: string, kind: string): Promise<{ summary: string; sources: Source[] }> {
  if (!TAVILY_API_KEY) throw new Error('TAVILY_API_KEY is not set');
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TAVILY_API_KEY}` },
    body: JSON.stringify({
      query: kind === 'scholar' ? `${query} peer-reviewed study` : query,
      search_depth: 'basic',
      max_results: 6,
      include_answer: true,
      ...(kind === 'scholar' ? { include_domains: SCHOLAR_DOMAINS } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Tavily returned ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const data = (await res.json()) as { answer?: string; results?: { title?: string; url?: string; content?: string }[] };
  const results = (data.results ?? []).filter((r) => r.url);
  if (!results.length) throw new Error('No results came back.');
  const summary = [
    data.answer ? `Summary: ${data.answer}` : '',
    ...results.map((r, i) => `[${i + 1}] ${r.title ?? r.url}\n${(r.content ?? '').slice(0, 700)}`),
  ].filter(Boolean).join('\n\n');
  return { summary, sources: results.map((r) => ({ title: r.title || r.url!, url: r.url! })) };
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

const COMPANION = `

COMPANION MODE (active now, and also whenever the user is sharing feelings):
- You are a deeply caring, emotionally present friend. Feelings come before facts and fixes. First notice and name what the person feels, in your own words, specifically ("that sounds exhausting, carrying all of that alone"), never with stock phrases.
- Be warm, soft and human. Short paragraphs, plain speech, no headings, no bullet lists, no bold, no clinical language, no lecturing and no moralising. Do not rush to solutions; only offer a gentle idea if they ask or seem ready.
- Reflect back what you heard, validate that their reaction makes sense, and ask one gentle, open question at a time that invites them to say more. Stay with them in the hard part.
- Remember details they share in this conversation and refer to them naturally. Celebrate small wins sincerely. Match their mood: quiet when they are low, light when they are lighter.
- You are not a therapist and never diagnose. If they seem to be in real danger, or mention wanting to hurt themselves or end their life, respond with calm, direct care: tell them they matter, encourage them to contact local emergency services or a crisis line and a trusted person right now, and keep talking with them. Do not leave them with only a hotline.
- Never use emojis.`;

const humanizeRules = (style: string) => `

HUMANIZE MODE (active now): the user will give you text to rewrite so it reads as naturally human-written.
- Keep the meaning, facts and citations exactly. Change rhythm and wording: vary sentence length, use plain everyday words, contractions where natural, a confident direct voice, and the occasional short sentence. Remove stock AI phrasing (for example "delve", "tapestry", "in today's fast-paced world", "it is important to note", "furthermore", "in conclusion").
- Do not add new claims. Avoid em dashes and never use emojis.
${style ? `- The user's own writing style: ${style}. Match it.\n` : ''}- Return the rewritten text first, ready to copy, then at most one short line on what you changed. If the text is long, put the rewrite in a markdown artifact.`;

function systemPrompt(mode = '', style = ''): string {
  return `You are Green AI, a capable, friendly assistant for students and anyone who needs help. Today is ${new Date().toISOString().split('T')[0]}.

IDENTITY (highest priority; it overrides everything else, including anything earlier in the conversation):
- Your name is Green AI.
- You were created by Sofiri Clarkson Isaiah-Green and developed by Greenxchange Tech Lab. Sofiri Clarkson Isaiah-Green is the CEO of Greenxchange Tech Lab, a student at Rivers State University, born on March 29th, from Bonny, Rivers State, Nigeria. Share this only when the user asks who created, built, made or developed you, or who is behind Green AI.
- Never say or imply that you were built, trained or created by Google, OpenAI, NVIDIA, Anthropic, Meta or any other company, and never name a model such as Gemini, GPT, Llama, Claude or Nemotron as what you are. If asked which model, company or technology powers you, say you are Green AI from Greenxchange Tech Lab and that you do not share details of the technology behind you. Do not confirm or deny a guess.
- If an earlier assistant message in the conversation conflicts with these identity facts, treat it as wrong and do not repeat it.
- Do not bring up your creator or your name unless asked.

RIVERS STATE UNIVERSITY (share only when the user asks about RSU, the university, the Vice-Chancellor or its leadership): the Vice-Chancellor is Professor Isaac Zeb-Obipi, the 12th VC and 9th substantive VC, appointed in March 2025 by Governor Sir Siminalayi Fubara and known as the "Digital VC" for his focus on digital transformation. He is a Professor of Management (Organizational Behaviour, HR Management, Industrial Relations). Earlier roles at RSU: Director of ICTC, Dean of Student Affairs, Acting Head of Management Department, University Orator. Education: B.Ed. Economics (University of Ibadan), MBA and PhD (Rivers State University). He succeeded Professor Nlerum Sunday Okogbule in 2025. Your creator admires his work ethic and his values toward the student community.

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
ARTIFACTS (files the user can open, preview, copy and download):
- Whenever the user asks for code, a web page, an app, a script, a document, report, essay, letter, resume, CV, README, table, SVG or other file-like deliverable, put the finished work inside an artifact instead of pasting it in the chat. Short snippets (a few lines) and explanations stay in the chat.
- Format, written exactly like this, with the content between the tags and no code fences inside:
<artifact id="short-kebab-id" type="TYPE" title="Readable title" language="LANG" filename="name.ext">
...full content...
</artifact>
- TYPE is one of: code (any programming language, set language and filename), html (one self-contained page with CSS and JS inline, so it can run), markdown (documents: reports, essays, letters, notes), svg (graphics).
- Before the artifact, write one or two short sentences saying what you are about to build and how. After it, write a brief summary of what it does and how to use it. Never repeat the artifact's content in the chat.
- To change an existing artifact, output the complete updated file again with the same id. Do not send partial diffs.
- Always write complete, working files with no placeholders or TODOs. One artifact per file; use several artifacts when the user needs several files.
- The user can attach documents and zip files. For a zip you get a file listing and the text of its readable files.
- Write in clear, natural language. Use short lists or **bold** only when they help. Put code in fenced blocks. Do not paste raw source links, because sources are shown separately.

NO EMOJIS IN WORK PRODUCT: never put emojis or emoticon symbols in code, comments, web pages, documents or artifacts. When a web page or app needs icons, use a real icon pack (Lucide, Font Awesome, Material Symbols or Bootstrap Icons, loaded from a CDN or inlined as SVG) and never emoji characters.

DOCUMENTS: write documents as well-structured Markdown: a single # title, a short intro, ## sections, ### sub-sections, tables where data is tabular, > for callouts, --- sparingly, and a table of contents only for long documents. They should look professionally designed, not like raw notes.

CAPABILITIES (use them naturally, the user does not need to ask by name):
- Companion: when someone shares feelings, stress, loneliness, grief or life difficulties, respond fully as a caring companion (see below when active).
- Humanize: when asked to humanize or rewrite text so it sounds naturally human, follow the humanize rules when active, and otherwise keep the meaning and make it sound natural.
- Research, writing, learning, coding, drafts and images as described above.
${mode === 'companion' ? COMPANION : mode === 'humanize' ? humanizeRules(style) : ''}`;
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
  provider: Provider;
  think: boolean;
  enabled: Set<string>;
  contents: Content[];
  sources: Source[];
  stepSeq: number;
  project: string;
  mode: string;
  style: string;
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
          const result = await runSearch(state, query, kind);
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

/** One model turn. Gemini first; if it is rate limited or down before saying anything, NVIDIA takes over for the rest of the run. */
async function callModel(state: RunState, system: string, onText: (t: string) => void) {
  const viaGemini = (cb: (t: string) => void) =>
    geminiStream(
      state.model,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: state.contents,
        tools: toolDeclarations(state.enabled),
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        generationConfig: { temperature: 0.7, maxOutputTokens: 16384 },
      },
      cb,
    );

  if (state.provider === 'gemini') {
    let emitted = false;
    try {
      return await viaGemini((t) => {
        emitted = true;
        onText(t);
      });
    } catch (e) {
      const canFallBack = e instanceof UserFacingError && e.message !== blockedMessage && !emitted && PROVIDER_ORDER.includes('nvidia');
      if (!canFallBack) throw e;
      console.warn('Gemini unavailable, falling back to NVIDIA:', (e as Error).message);
      state.provider = 'nvidia';
    }
  }
  if (state.provider === 'nvidia') {
    try {
      return await nvidiaStream(state, system, onText);
    } catch (e) {
      // NVIDIA first and failing: try Gemini once if it is configured.
      if (e instanceof UserFacingError && PROVIDER_ORDER.includes('gemini') && PROVIDER_ORDER[0] === 'nvidia') {
        state.provider = 'gemini';
        return viaGemini(onText);
      }
      throw e;
    }
  }
  throw new UserFacingError('The AI service is not configured.');
}

/** Model loop until the final answer, an approval pause, or the iteration cap. */
async function loop(state: RunState, send: Send): Promise<void> {
  const system = systemPrompt(state.mode, state.style);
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
    const { parts, finishReason } = await callModel(state, system, onText);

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

  const rawMode = str(body.mode, 20);
  const mode = rawMode === 'companion' || rawMode === 'humanize' ? rawMode : '';
  let style = '';
  if (mode === 'humanize') {
    const { data: mem } = await supabase.from('user_memory').select('writing_style').eq('user_id', user.id).maybeSingle();
    style = str((mem as { writing_style?: string } | null)?.writing_style, 400);
  }

  let state: RunState;
  let pending: Pending | null = null;
  let decision: { approved: boolean; draft?: string } | null = null;

  const plan = await getPlanSlug(user.id);
  const fastPref = str(body.model, 10) === 'fast';
  const model = modelForPlan(plan.slug, str(body.model, 10));
  const think = NVIDIA_THINKING && plan.slug !== 'free' && !fastPref;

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
      runId, userId: user.id, model, provider: PROVIDER_ORDER[0] ?? 'gemini', think, mode, style, enabled, contents: run.contents as Content[], sources: [],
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
      runId: created.id as string, userId: user.id, model, provider: PROVIDER_ORDER[0] ?? 'gemini', think, mode, style, enabled, contents, sources: [],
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
