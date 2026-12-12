import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { requireAdmin, corsHeaders, handleCors, errorResponse, createServiceClient, AuthError } from '../_shared/admin.ts';

const reply = (headers: Record<string, string>, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

const STOP = new Set('the a an and or but to of in on for with is are was were be been it this that you your i me my we our can could would should do does did how what why when where who which about from as at by not no yes please help make write give tell show create need want like just have has had will if so up out into than then them they their there here more some any all one use using get'.split(' '));

// GET -> prompt analytics + the operator notes. POST { prompt_addendum } -> save operator notes (appended to the agent's system prompt).
serve(async (req) => {
  const headers = corsHeaders();
  const cors = handleCors(req, headers);
  if (cors) return cors;
  try {
    const supabase = createServiceClient();
    if (req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const text = typeof body.prompt_addendum === 'string' ? body.prompt_addendum.slice(0, 3000) : '';
      const { user } = await requireAdmin(supabase, req, { permission: 'feature_flags.manage', audit: { action: 'prompt.update', target_type: 'app_settings', target_id: 'prompt_addendum', metadata: { length: text.length } } });
      await supabase.from('app_settings').upsert({ key: 'prompt_addendum', value: { text }, updated_by: user.id, updated_at: new Date().toISOString() });
      return reply(headers, { ok: true });
    }
    if (req.method !== 'GET') return reply(headers, { error: 'Method not allowed' }, 405);
    await requireAdmin(supabase, req, { permission: 'analytics.view' });
    const since = new Date(Date.now() - 30 * 86400_000).toISOString();
    const [{ data: runs }, { data: setting }] = await Promise.all([
      supabase.from('agent_runs').select('id, user_id, task, status, created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(3000),
      supabase.from('app_settings').select('value').eq('key', 'prompt_addendum').maybeSingle(),
    ]);
    const list = (runs ?? []) as { id: string; user_id: string; task: string; status: string; created_at: string }[];
    const perDay: Record<string, number> = {};
    const words: Record<string, number> = {};
    let chars = 0;
    for (const r of list) {
      const d = r.created_at.slice(0, 10);
      perDay[d] = (perDay[d] ?? 0) + 1;
      chars += r.task.length;
      for (const w of r.task.toLowerCase().match(/[a-z]{4,}/g) ?? []) if (!STOP.has(w)) words[w] = (words[w] ?? 0) + 1;
    }
    const ids = [...new Set(list.slice(0, 40).map((r) => r.user_id))];
    const { data: people } = ids.length ? await supabase.from('profiles').select('id, email').in('id', ids) : { data: [] };
    const email = new Map((people ?? []).map((p: { id: string; email: string }) => [p.id, p.email]));
    return reply(headers, {
      total: list.length,
      avg_length: list.length ? Math.round(chars / list.length) : 0,
      per_day: Object.entries(perDay).sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
      top_terms: Object.entries(words).sort(([, a], [, b]) => b - a).slice(0, 25).map(([term, count]) => ({ term, count })),
      recent: list.slice(0, 40).map((r) => ({ id: r.id, email: email.get(r.user_id) ?? null, task: r.task.slice(0, 160), status: r.status, created_at: r.created_at })),
      prompt_addendum: ((setting?.value as { text?: string } | undefined)?.text) ?? '',
    });
  } catch (error) {
    return errorResponse(error, headers);
  }
});
