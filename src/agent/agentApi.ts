import { supabase } from '../lib/supabase';
import type { AgentEvent } from './types';

export interface AgentRequest {
  task?: string;
  runId?: string;
  approval?: { approved: boolean; draft?: string };
  tools?: string[];
  context?: { project?: string };
}

/** Streams the agent run. Resolves when the server closes the stream. */
export async function streamAgent(
  body: AgentRequest,
  onEvent: (e: AgentEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in to use the agent.');

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/v1-agent-run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || `Request failed (${res.status}).`);
  }
  if (!res.body) throw new Error('Streaming is not supported by this browser.');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        try {
          onEvent(JSON.parse(line.slice(6)) as AgentEvent);
        } catch {
          /* ignore malformed line */
        }
      }
    }
  }
}
