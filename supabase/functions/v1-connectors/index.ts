// supabase/functions/v1-connectors/index.ts
// Connect / disconnect Telegram, Zotero and Mood Tracker. Tokens are stored server side and never returned.
//   POST { action: 'status' }
//   POST { action: 'connect', connector: 'telegram', token }
//   POST { action: 'link', connector: 'telegram' }            (after the user has messaged the bot)
//   POST { action: 'connect', connector: 'zotero', userId, apiKey }
//   POST { action: 'connect', connector: 'mood' }
//   POST { action: 'disconnect', connector }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.74.0';

const supabase = createClient(Deno.env.get('SB_URL') ?? '', Deno.env.get('SB_SERVICE_ROLE_KEY') ?? '');
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
type Json = Record<string, unknown>;
const json = (b: Json, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function fetchJson(url: string, init?: RequestInit) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12000) });
  return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as Json };
}

async function save(userId: string, connector: string, config: Json) {
  const { error } = await supabase.from('user_connectors').upsert({ user_id: userId, connector_id: connector, config, updated_at: new Date().toISOString() });
  return !error;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data: auth } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
  const user = auth.user;
  if (!user) return json({ error: 'Please sign in.' }, 401);
  let body: Json;
  try {
    body = (await req.json()) as Json;
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }
  const action = str(body.action, 20);
  const connector = str(body.connector, 20);

  if (action === 'status') {
    const { data } = await supabase.from('user_connectors').select('connector_id, config').eq('user_id', user.id);
    const out: Record<string, Json> = {};
    for (const r of (data ?? []) as { connector_id: string; config: Json }[]) {
      const c = r.config;
      out[r.connector_id] =
        r.connector_id === 'telegram'
          ? { label: `@${str(c.bot_username)}`, linked: !!c.chat_id, chat: str(c.chat_name) }
          : r.connector_id === 'zotero'
            ? { label: `Library ${str(c.user_id)}` }
            : {};
    }
    return json({ connected: out });
  }

  if (action === 'disconnect') {
    if (!['telegram', 'zotero', 'mood'].includes(connector)) return json({ error: 'Unknown connector.' }, 400);
    await supabase.from('user_connectors').delete().eq('user_id', user.id).eq('connector_id', connector);
    return json({ ok: true });
  }

  if (action === 'connect' && connector === 'mood') {
    return (await save(user.id, 'mood', {})) ? json({ ok: true }) : json({ error: 'Could not connect.' }, 500);
  }

  if (action === 'connect' && connector === 'telegram') {
    const t = str(body.token, 100);
    if (!/^\d{6,12}:[\w-]{30,}$/.test(t)) return json({ error: 'That does not look like a bot token. Copy it from @BotFather.' }, 400);
    const me = await fetchJson(`https://api.telegram.org/bot${t}/getMe`).catch(() => null);
    const username = str((me?.data.result as Json | undefined)?.username, 80);
    if (!me?.ok || !username) return json({ error: 'Telegram rejected that token.' }, 400);
    if (!(await save(user.id, 'telegram', { token: t, bot_username: username, chat_id: null }))) return json({ error: 'Could not save.' }, 500);
    return json({ ok: true, bot: username });
  }

  if (action === 'link' && connector === 'telegram') {
    const { data: row } = await supabase.from('user_connectors').select('config').eq('user_id', user.id).eq('connector_id', 'telegram').maybeSingle();
    const cfg = (row?.config ?? null) as Json | null;
    if (!cfg?.token) return json({ error: 'Connect your bot first.' }, 400);
    const up = await fetchJson(`https://api.telegram.org/bot${cfg.token}/getUpdates?limit=20`).catch(() => null);
    const items = ((up?.data.result as Json[] | undefined) ?? []).reverse();
    const msg = items.map((u) => u.message as Json | undefined).find((m) => m && (m.chat as Json)?.type === 'private');
    if (!msg) return json({ error: `Send any message to @${str(cfg.bot_username)} in Telegram, then tap Link again.` }, 404);
    const chat = msg.chat as Json;
    const name = [str(chat.first_name, 60), str(chat.last_name, 60)].filter(Boolean).join(' ') || str(chat.username, 60);
    await save(user.id, 'telegram', { ...cfg, chat_id: chat.id, chat_name: name });
    return json({ ok: true, chat: name });
  }

  if (action === 'connect' && connector === 'zotero') {
    const id = str(body.userId, 20);
    const key = str(body.apiKey, 80);
    if (!/^\d{1,12}$/.test(id) || !/^[A-Za-z0-9]{10,60}$/.test(key)) return json({ error: 'Enter your numeric Zotero user ID and an API key.' }, 400);
    const r = await fetchJson(`https://api.zotero.org/users/${id}/items?limit=1`, { headers: { 'Zotero-API-Key': key } }).catch(() => null);
    if (!r?.ok) return json({ error: 'Zotero rejected those details. Check the user ID and that the key can read your library.' }, 400);
    return (await save(user.id, 'zotero', { user_id: id, api_key: key })) ? json({ ok: true }) : json({ error: 'Could not save.' }, 500);
  }

  return json({ error: 'Unknown action.' }, 400);
});
