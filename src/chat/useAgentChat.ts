import { useCallback, useEffect, useRef, useState } from 'react';
import { streamAgent, type AgentAttachment, type AgentRequest } from '../agent/agentApi';
import { readEnabledTools } from '../connectors/catalog';
import { TOOL_LABEL } from '../agent/toolLabels';
import type { AgentEvent } from '../agent/types';
import { useAuth } from '../auth/hooks/useAuth';
import { getSettings } from '../settings/settings';
import { markChatted } from './chatFlag';
import { attachmentText } from './files';
import { createThread, loadThread, saveMessage, touchThread } from './threadStore';
import type { Attachment, ChatMessage, ChatMode } from './types';

const newId = () => crypto.randomUUID();

function applyEvent(m: ChatMessage, e: AgentEvent): ChatMessage {
  switch (e.type) {
    case 'run':
      return { ...m, runId: e.runId };
    case 'delta':
      return { ...m, text: m.text + e.text };
    case 'plan':
      return {
        ...m,
        steps: e.steps.map((s) => ({ id: s.id, title: s.title, tool: s.tool, status: 'waiting', detail: `${TOOL_LABEL[s.tool] ?? s.tool} · waiting` })),
      };
    case 'step': {
      const steps = m.steps ?? [];
      const existing = steps.findIndex((s) => s.id === e.id);
      // Adopt the first waiting plan step that uses the same tool, else append.
      const adopt = existing === -1 ? steps.findIndex((s) => s.status === 'waiting' && s.tool === e.tool) : -1;
      const idx = existing !== -1 ? existing : adopt;
      if (idx === -1) {
        return { ...m, steps: [...steps, { id: e.id, title: e.title, tool: e.tool, status: e.status, detail: e.detail }] };
      }
      return { ...m, steps: steps.map((s, i) => (i === idx ? { ...s, id: e.id, status: e.status, detail: e.detail } : s)) };
    }
    case 'approval':
      return { ...m, approval: e.approval, status: 'awaiting_approval' };
    case 'draft':
      return { ...m, drafts: [...(m.drafts ?? []), e.draft] };
    case 'image':
      return { ...m, images: [...(m.images ?? []), e.url] };
    case 'sources': {
      const merged = [...(m.sources ?? [])];
      for (const item of e.items) if (!merged.some((x) => x.url === item.url)) merged.push(item);
      return { ...m, sources: merged };
    }
    case 'done':
      return { ...m, status: 'done', approval: null };
    case 'error':
      return { ...m, status: 'error', error: e.message, approval: null };
  }
}

const toHistory = (messages: ChatMessage[]) =>
  messages
    .filter((m) => m.text.trim() && m.status !== 'running')
    .map((m) => ({
      role: m.role === 'user' ? ('user' as const) : ('model' as const),
      // Earlier uploads stay in context for follow-up questions.
      text:
        m.role === 'user' && m.attachments?.length
          ? [m.text, ...m.attachments.filter((a) => a.kind === 'text').map((a) => `[Attached file: ${a.name}]\n${attachmentText(a)}`)].join('\n\n')
          : m.text,
    }));

const toRequestAttachments = (files: Attachment[]): AgentAttachment[] =>
  files.map((f) => ({ name: f.name, kind: f.kind, text: f.text, mime: f.mime, data: f.data }));

export function useAgentChat(routeThreadId: string | undefined, onThreadCreated: (id: string) => void, initialMode: ChatMode = '') {
  const { user } = useAuth();
  const userId = user?.id;

  const [threadId, setThreadId] = useState<string | null>(routeThreadId ?? null);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<ChatMode>(initialMode);
  const modeRef = useRef<ChatMode>(initialMode);
  modeRef.current = mode;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(Boolean(routeThreadId));
  const [loadError, setLoadError] = useState('');

  const threadIdRef = useRef<string | null>(routeThreadId ?? null);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const abortRef = useRef<AbortController | null>(null);
  const curRef = useRef<ChatMessage | null>(null); // agent message being streamed
  const projectRef = useRef<string | undefined>(undefined);

  const lockRef = useRef(false); // blocks a second send while one is starting or running
  const busy = messages.some((m) => m.status === 'running');

  // ── load / reset when the URL points somewhere else ──
  useEffect(() => {
    if (routeThreadId === threadIdRef.current) return; // we just created it ourselves
    abortRef.current?.abort();
    threadIdRef.current = routeThreadId ?? null;
    setThreadId(routeThreadId ?? null);
    setLoadError('');
    if (!routeThreadId) {
      setMessages([]);
      setTitle('');
      setMode(initialMode);
      setLoading(false);
      return;
    }
    if (!userId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadThread(routeThreadId)
      .then((t) => {
        if (cancelled) return;
        if (!t) setLoadError('This chat was not found.');
        else {
          setMessages(t.messages);
          setTitle(t.title);
          setMode(t.mode);
        }
      })
      .catch((e) => {
        console.error('Could not load chat:', e);
        if (!cancelled) setLoadError('Could not load this chat.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeThreadId, userId]);

  // Initial load for a direct visit to /agent/:id once the user is known
  useEffect(() => {
    if (!routeThreadId || !userId || messagesRef.current.length > 0 || loadError) return;
    if (routeThreadId !== threadIdRef.current) return;
    let cancelled = false;
    setLoading(true);
    loadThread(routeThreadId)
      .then((t) => {
        if (cancelled) return;
        if (!t) setLoadError('This chat was not found.');
        else {
          setMessages(t.messages);
          setTitle(t.title);
          setMode(t.mode);
        }
      })
      .catch((e) => {
        console.error('Could not load chat:', e);
        if (!cancelled) setLoadError('Could not load this chat.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const persist = useCallback(
    (m: ChatMessage) => {
      const id = threadIdRef.current;
      if (!userId || !id) return;
      saveMessage(userId, id, m, modeRef.current)
        .then(() => touchThread(id))
        .catch((e) => console.error('Could not save message:', e));
    },
    [userId]
  );

  const replaceMessage = (m: ChatMessage) => setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));

  /** Plugins and design system the user switched on. */
function styleFields(): Pick<AgentRequest, 'plugins' | 'customPlugins' | 'design'> {
  const s = getSettings();
  const custom = s.customPlugins.filter((p) => p.on && p.instructions.trim());
  return {
    plugins: s.plugins.length ? s.plugins : undefined,
    customPlugins: custom.length ? custom.map((p) => ({ name: p.name, instructions: p.instructions })) : undefined,
    design: s.design === 'custom' && s.customDesign.name ? { custom: s.customDesign } : s.design ? { id: s.design } : undefined,
  };
}

/** Stream one request into the agent message `base`. */
  const runInto = useCallback(
    async (base: ChatMessage, body: AgentRequest) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let cur = base;
      curRef.current = cur;
      let ended = false;

      try {
        await streamAgent(
          { ...body, tools: readEnabledTools(), model: getSettings().model, memory: getSettings().memory, mode: modeRef.current || undefined, ...styleFields() },
          (e) => {
            if (ctrl.signal.aborted) return;
            cur = applyEvent(cur, e);
            curRef.current = cur;
            if (e.type === 'done' || e.type === 'error' || e.type === 'approval') ended = true;
            replaceMessage(cur);
          },
          ctrl.signal
        );
        if (!ended && !ctrl.signal.aborted) {
          cur = { ...cur, status: 'error', error: 'The connection was lost before the reply finished.' };
          replaceMessage(cur);
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        cur = { ...cur, status: 'error', error: err instanceof Error ? err.message : 'Something went wrong.', approval: null };
        replaceMessage(cur);
      }
      if (!ctrl.signal.aborted) persist(cur);
    },
    [persist]
  );

  const send = useCallback(
    async (text: string, files: Attachment[], projectContext?: string) => {
      if (!userId || busy || lockRef.current) return;
      lockRef.current = true;
      try {
      projectRef.current = projectContext;
      markChatted();

      let id = threadIdRef.current;
      if (!id) {
        id = newId();
        const newTitle = (text || files[0]?.name || 'New chat').replace(/\s+/g, ' ').trim().slice(0, 60);
        threadIdRef.current = id;
        setThreadId(id);
        setTitle(newTitle);
        try {
          await createThread(userId, id, newTitle);
        } catch (e) {
          console.error('Could not create chat:', e);
        }
        onThreadCreated(id);
      }

      const history = toHistory(messagesRef.current);
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: newId(), role: 'user', text, createdAt: now,
        attachmentNames: files.length ? files.map((f) => f.name) : undefined,
        attachments: files.length ? files : undefined,
      };
      const agentMsg: ChatMessage = {
        id: newId(), role: 'agent', text: '', createdAt: now + 1, status: 'running',
        steps: [], sources: [], drafts: [], images: [], approval: null, runId: null,
      };
      setMessages((prev) => [...prev, userMsg, agentMsg]);
      persist(userMsg);
      await runInto(agentMsg, {
        message: text,
        history,
        attachments: files.length ? toRequestAttachments(files) : undefined,
        context: { project: projectContext },
      });
      } finally {
        lockRef.current = false;
      }
    },
    [userId, busy, persist, runInto, onThreadCreated]
  );

  const decide = useCallback(
    async (approved: boolean, draft?: string) => {
      const m = [...messagesRef.current].reverse().find((x) => x.role === 'agent' && x.status === 'awaiting_approval');
      if (!m?.runId) return;
      const base: ChatMessage = {
        ...m,
        approval: null,
        status: 'running',
        text: m.text && !m.text.endsWith('\n\n') ? `${m.text}\n\n` : m.text,
      };
      replaceMessage(base);
      await runInto(base, { runId: m.runId, approval: { approved, draft } });
    },
    [runInto]
  );

  const retry = useCallback(async () => {
    const list = messagesRef.current;
    const last = list[list.length - 1];
    if (!last || last.role !== 'agent' || last.status === 'running') return;
    const userIdx = list.length - 2;
    const userMsg = list[userIdx];
    if (!userMsg || userMsg.role !== 'user') return;
    const history = toHistory(list.slice(0, userIdx));
    const fresh: ChatMessage = {
      id: newId(), role: 'agent', text: '', createdAt: Date.now(), status: 'running',
      steps: [], sources: [], drafts: [], images: [], approval: null, runId: null,
    };
    setMessages([...list.slice(0, -1), fresh]);
    await runInto(fresh, { message: userMsg.text, history, context: { project: projectRef.current } });
  }, [runInto]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    const cur = curRef.current;
    if (!cur) return;
    const stopped: ChatMessage = { ...cur, status: 'stopped', approval: null };
    replaceMessage(stopped);
    persist(stopped);
  }, [persist]);

  return { mode, setMode, threadId, title, messages, loading, loadError, busy, send, decide, retry, stop };
}
