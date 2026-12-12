import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { requireAdmin, corsHeaders, handleCors, errorResponse, createServiceClient, AuthError } from '../_shared/admin.ts';

const reply = (headers: Record<string, string>, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

// GET -> flags. POST { flag_key, enabled?, description? } -> create or update. POST { flag_key, delete: true } -> remove.
serve(async (req) => {
  const headers = corsHeaders();
  const cors = handleCors(req, headers);
  if (cors) return cors;
  try {
    const supabase = createServiceClient();
    if (req.method === 'GET') {
      await requireAdmin(supabase, req, { permission: 'analytics.view' });
      const { data } = await supabase.from('feature_flags').select('*').order('flag_key');
      return reply(headers, { flags: data ?? [] });
    }
    if (req.method !== 'POST') return reply(headers, { error: 'Method not allowed' }, 405);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const key = typeof body.flag_key === 'string' ? body.flag_key.trim().toLowerCase() : '';
    if (!/^[a-z][a-z0-9_]{2,59}$/.test(key)) throw new AuthError('Flag key must be 3-60 characters: lowercase letters, numbers, underscores.', 400);
    if (body.delete === true) {
      await requireAdmin(supabase, req, { permission: 'feature_flags.manage', audit: { action: 'flag.delete', target_type: 'feature_flag', target_id: key } });
      await supabase.from('feature_flags').delete().eq('flag_key', key);
      return reply(headers, { ok: true });
    }
    const patch: Record<string, unknown> = { flag_key: key, updated_at: new Date().toISOString() };
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (typeof body.description === 'string') patch.description = body.description.slice(0, 300);
    await requireAdmin(supabase, req, {
      permission: 'feature_flags.manage',
      audit: { action: 'flag.update', target_type: 'feature_flag', target_id: key, metadata: { enabled: patch.enabled ?? null } },
    });
    const { error } = await supabase.from('feature_flags').upsert(patch, { onConflict: 'flag_key' });
    if (error) throw new Error('Could not save the flag.');
    return reply(headers, { ok: true });
  } catch (error) {
    return errorResponse(error, headers);
  }
});
