import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { requireAdmin, corsHeaders, handleCors, errorResponse, createServiceClient, AuthError } from '../_shared/admin.ts';

const reply = (headers: Record<string, string>, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

// File analytics from chat attachments (messages.metadata) plus the legacy file_uploads table.
serve(async (req) => {
  const headers = corsHeaders();
  const cors = handleCors(req, headers);
  if (cors) return cors;
  try {
    if (req.method !== 'GET') return reply(headers, { error: 'Method not allowed' }, 405);
    const supabase = createServiceClient();
    await requireAdmin(supabase, req, { permission: 'analytics.view' });
    const since = new Date(Date.now() - 30 * 86400_000).toISOString();
    const [{ data: msgs }, { data: legacy }] = await Promise.all([
      supabase.from('messages').select('user_id, metadata, created_at').eq('role', 'user').gte('created_at', since).order('created_at', { ascending: false }).limit(5000),
      supabase.from('file_uploads').select('user_id, file_name, file_size, file_type, uploaded_at').gte('uploaded_at', since).limit(2000),
    ]);
    const files: { user_id: string; name: string; at: string; size: number }[] = [];
    for (const m of (msgs ?? []) as { user_id: string; metadata: { attachmentNames?: string[] } | null; created_at: string }[]) {
      for (const n of m.metadata?.attachmentNames ?? []) if (typeof n === 'string') files.push({ user_id: m.user_id, name: n, at: m.created_at, size: 0 });
    }
    for (const f of (legacy ?? []) as { user_id: string; file_name: string; file_size: number; uploaded_at: string }[]) files.push({ user_id: f.user_id, name: f.file_name, at: f.uploaded_at, size: f.file_size });
    const ext = (n: string) => (n.includes('.') ? n.split('.').pop()!.toLowerCase().slice(0, 8) : 'other');
    const byType: Record<string, number> = {};
    const perDay: Record<string, number> = {};
    const perUser: Record<string, number> = {};
    for (const f of files) {
      byType[ext(f.name)] = (byType[ext(f.name)] ?? 0) + 1;
      const d = f.at.slice(0, 10);
      perDay[d] = (perDay[d] ?? 0) + 1;
      perUser[f.user_id] = (perUser[f.user_id] ?? 0) + 1;
    }
    const topIds = Object.entries(perUser).sort(([, a], [, b]) => b - a).slice(0, 10);
    const { data: people } = topIds.length ? await supabase.from('profiles').select('id, email').in('id', topIds.map(([id]) => id)) : { data: [] };
    const email = new Map((people ?? []).map((p: { id: string; email: string }) => [p.id, p.email]));
    return reply(headers, {
      total_30d: files.length,
      total_bytes: files.reduce((n, f) => n + f.size, 0),
      by_type: Object.entries(byType).sort(([, a], [, b]) => b - a).map(([type, count]) => ({ type, count })),
      per_day: Object.entries(perDay).sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
      top_users: topIds.map(([id, count]) => ({ email: email.get(id) ?? id.slice(0, 8), count })),
      recent: files.slice(0, 30).map((f) => ({ name: f.name.slice(0, 80), email: email.get(f.user_id) ?? null, at: f.at })),
    });
  } catch (error) {
    return errorResponse(error, headers);
  }
});
