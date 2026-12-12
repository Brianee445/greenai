import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { requireAdmin, corsHeaders, handleCors, errorResponse, createServiceClient, AuthError } from '../_shared/admin.ts';

const reply = (headers: Record<string, string>, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

const SECRETS = ['GEMINI_API_KEY', 'NVIDIA_API_KEY', 'TAVILY_API_KEY', 'ADMIN_PASSCODE', 'PAYSTACK_SECRET_KEY'];

serve(async (req) => {
  const headers = corsHeaders();
  const cors = handleCors(req, headers);
  if (cors) return cors;
  try {
    if (req.method !== 'GET') return reply(headers, { error: 'Method not allowed' }, 405);
    const supabase = createServiceClient();
    await requireAdmin(supabase, req, { permission: 'system.view' });

    const t0 = Date.now();
    await supabase.from('plans').select('slug', { head: true, count: 'exact' });
    const dbMs = Date.now() - t0;

    const since24 = new Date(Date.now() - 24 * 3600_000).toISOString();
    const stuckBefore = new Date(Date.now() - 10 * 60_000).toISOString();
    const [{ data: runs }, { data: recentErrors }, { count: stuck }, { count: users }, { count: banned }, { data: flags }, { count: fails }] = await Promise.all([
      supabase.from('agent_runs').select('status, provider, created_at, updated_at').gte('created_at', since24).limit(5000),
      supabase.from('agent_runs').select('id, error, provider, created_at').eq('status', 'error').order('created_at', { ascending: false }).limit(10),
      supabase.from('agent_runs').select('id', { count: 'exact', head: true }).eq('status', 'running').lt('updated_at', stuckBefore),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).not('banned_at', 'is', null),
      supabase.from('feature_flags').select('flag_key, enabled').eq('enabled', true),
      supabase.from('security_events').select('id', { count: 'exact', head: true }).eq('kind', 'admin_passcode_fail').gte('created_at', since24),
    ]);
    const list = (runs ?? []) as { status: string; provider: string | null; created_at: string; updated_at: string }[];
    const by = (f: (r: (typeof list)[number]) => string) => list.reduce<Record<string, number>>((m, r) => ((m[f(r)] = (m[f(r)] ?? 0) + 1), m), {});
    const done = list.filter((r) => r.status === 'done');
    const avgSeconds = done.length ? Math.round(done.reduce((n, r) => n + (new Date(r.updated_at).getTime() - new Date(r.created_at).getTime()) / 1000, 0) / done.length) : 0;
    const errors = list.filter((r) => r.status === 'error').length;

    return reply(headers, {
      checked_at: new Date().toISOString(),
      database: { ok: true, latency_ms: dbMs },
      secrets: SECRETS.map((name) => ({ name, set: !!Deno.env.get(name) })),
      runs_24h: { total: list.length, errors, error_rate: list.length ? Math.round((errors / list.length) * 1000) / 10 : 0, avg_seconds: avgSeconds, by_status: by((r) => r.status), by_provider: by((r) => r.provider ?? 'unknown'), stuck: stuck ?? 0 },
      recent_errors: recentErrors ?? [],
      users: { total: users ?? 0, banned: banned ?? 0 },
      failed_admin_logins_24h: fails ?? 0,
      active_flags: (flags ?? []).map((f: { flag_key: string }) => f.flag_key),
    });
  } catch (error) {
    return errorResponse(error, headers);
  }
});
