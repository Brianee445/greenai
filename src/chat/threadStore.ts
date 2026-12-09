import { supabase } from '../lib/supabase';
import type { ChatMessage, MessageStatus, ThreadSummary } from './types';

// Threads reuse the existing `conversations` and `messages` tables, so the admin
// conversation viewer keeps working. Agent details live in messages.metadata.
const db = supabase as never as {
  from: (table: 'conversations' | 'messages') => ReturnType<typeof supabase.from>;
};

interface MessageRow {
  id: string;
  role: string;
  content: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export async function listThreads(userId: string): Promise<ThreadSummary[]> {
  const { data, error } = await db
    .from('conversations')
    .select('id,title,updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return ((data ?? []) as { id: string; title: string; updated_at: string }[]).map((r) => ({
    id: r.id,
    title: r.title,
    updatedAt: new Date(r.updated_at).getTime(),
  }));
}

export async function loadThread(id: string): Promise<{ title: string; messages: ChatMessage[] } | null> {
  const { data: conv, error: convErr } = await db.from('conversations').select('id,title').eq('id', id).maybeSingle();
  if (convErr) throw convErr;
  if (!conv) return null;

  const { data, error } = await db
    .from('messages')
    .select('id,role,content,metadata,created_at')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true });
  if (error) throw error;

  const messages = ((data ?? []) as MessageRow[]).map((r): ChatMessage => {
    const meta = r.metadata ?? {};
    if (r.role === 'user') {
      return {
        id: r.id,
        role: 'user',
        text: r.content,
        createdAt: new Date(r.created_at).getTime(),
        attachmentNames: (meta.attachmentNames as string[] | undefined) ?? undefined,
      };
    }
    return {
      id: r.id,
      role: 'agent',
      text: r.content,
      createdAt: new Date(r.created_at).getTime(),
      status: ((meta.status as MessageStatus | undefined) ?? 'done'),
      steps: (meta.steps as ChatMessage['steps']) ?? [],
      sources: (meta.sources as ChatMessage['sources']) ?? [],
      drafts: (meta.drafts as ChatMessage['drafts']) ?? [],
      images: (meta.images as string[]) ?? [],
      approval: (meta.approval as ChatMessage['approval']) ?? null,
      runId: (meta.runId as string | undefined) ?? null,
      error: (meta.error as string | undefined) ?? undefined,
    };
  });
  return { title: (conv as { title: string }).title, messages };
}

export async function createThread(userId: string, id: string, title: string): Promise<void> {
  const { error } = await db.from('conversations').insert({ id, user_id: userId, title });
  if (error) throw error;
}

export async function touchThread(id: string): Promise<void> {
  const { error } = await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}

export async function saveMessage(userId: string, threadId: string, m: ChatMessage): Promise<void> {
  const metadata =
    m.role === 'user'
      ? { attachmentNames: m.attachmentNames ?? [] }
      : {
          status: m.status,
          steps: m.steps ?? [],
          sources: m.sources ?? [],
          drafts: m.drafts ?? [],
          images: m.images ?? [],
          approval: m.approval ?? null,
          runId: m.runId ?? null,
          error: m.error ?? null,
        };
  const { error } = await db.from('messages').upsert(
    {
      id: m.id,
      conversation_id: threadId,
      user_id: userId,
      role: m.role === 'user' ? 'user' : 'ai',
      content: m.text,
      mode: 'agent',
      metadata,
      created_at: new Date(m.createdAt).toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function deleteThread(id: string): Promise<void> {
  const { error } = await db.from('conversations').delete().eq('id', id);
  if (error) throw error;
}
