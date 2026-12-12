import { supabase } from '../lib/supabase';
import { FUNCTIONS_URL } from '../admin/services/functionsUrl';

export interface ConnectionInfo {
  label?: string;
  linked?: boolean;
  chat?: string;
}
export type Connections = Record<string, ConnectionInfo>;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${FUNCTIONS_URL}/v1-connectors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('The connectors service is not deployed yet.');
  }
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Something went wrong.');
  return data as T;
}

export const connectionStatus = () => call<{ connected: Connections }>({ action: 'status' }).then((r) => r.connected);
export const connectTelegram = (token: string) => call<{ bot: string }>({ action: 'connect', connector: 'telegram', token });
export const linkTelegram = () => call<{ chat: string }>({ action: 'link', connector: 'telegram' });
export const connectZotero = (userId: string, apiKey: string) => call({ action: 'connect', connector: 'zotero', userId, apiKey });
export const connectMood = () => call({ action: 'connect', connector: 'mood' });
export const disconnect = (connector: string) => call({ action: 'disconnect', connector });
