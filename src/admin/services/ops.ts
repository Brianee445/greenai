import { supabase } from '../../lib/supabase';
import { FUNCTIONS_URL } from './functionsUrl';

/** One call path for the newer admin pages (the passcode header is added by services/passcode.ts). */
export async function adminCall<T>(fn: string, opts?: { method?: 'GET' | 'POST'; body?: unknown; query?: Record<string, string | number> }): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  const qs = opts?.query ? `?${new URLSearchParams(Object.entries(opts.query).map(([k, v]) => [k, String(v)]))}` : '';
  const res = await fetch(`${FUNCTIONS_URL}/${fn}${qs}`, {
    method: opts?.method ?? 'GET',
    headers: { Authorization: `Bearer ${session?.access_token ?? ''}`, ...(opts?.body ? { 'Content-Type': 'application/json' } : {}) },
    body: opts?.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`${fn} is not deployed yet.`);
  }
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
  return data as T;
}
