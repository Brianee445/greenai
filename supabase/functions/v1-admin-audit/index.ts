import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { requireAdmin, corsHeaders, handleCors, errorResponse, createServiceClient, AuthError } from '../_shared/admin.ts';

const reply = (headers: Record<string, string>, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

// GET ?page=1&action=&kind=  -> { logs, total, events }
serve(async (req) => {
  const headers = corsHeaders();
  const cors = handleCors(req, headers);
  if (cors) return cors;
  try {
    if (req.method !== 'GET') return reply(headers, { error: 'Method not allowed' }, 405);
    const supabase = createServiceClient();
    await requireAdmin(supabase, req, { permission: 'audit_logs.view' });
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const action = (url.searchParams.get('action') ?? '').slice(0, 60);
    const size = 25;
    let q = supabase.from('admin_audit_logs').select('id, admin_id, action, target_type, target_id, metadata, ip_address, created_at', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * size, page * size - 1);
    if (action) q = q.ilike('action', `%${action.replace(/[%_]/g, '')}%`);
    const { data: logs, count } = await q;
    const ids = [...new Set((logs ?? []).map((l: { admin_id: string }) => l.admin_id))];
    const { data: people } = ids.length ? await supabase.from('profiles').select('id, email').in('id', ids) : { data: [] };
    const email = new Map((people ?? []).map((p: { id: string; email: string }) => [p.id, p.email]));
    const { data: events } = await supabase.from('security_events').select('id, kind, ip_address, created_at, detail').order('created_at', { ascending: false }).limit(30);
    return reply(headers, {
      total: count ?? 0,
      page,
      size,
      logs: (logs ?? []).map((l: { admin_id: string }) => ({ ...l, admin_email: email.get(l.admin_id) ?? null })),
      events: events ?? [],
    });
  } catch (error) {
    return errorResponse(error, headers);
  }
});
