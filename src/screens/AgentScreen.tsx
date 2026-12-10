import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Compass, FileText, Leaf, PenLine, SquarePen } from 'lucide-react';
import { Card, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { SAMPLE_TASKS } from '../agent/sampleRun';
import { useAuth } from '../auth/hooks/useAuth';
import { useAuthModal } from '../auth/providers/AuthModalProvider';
import { CHAPTERS, STATUS_LABEL, useProject } from '../project/useProject';
import { Composer } from '../chat/Composer';
import { MessageView } from '../chat/MessageView';
import { ArtifactPanel } from '../chat/ArtifactPanel';
import { parseThread, type Artifact } from '../chat/artifacts';
import { hasChatted, markChatted } from '../chat/chatFlag';
import { listThreads } from '../chat/threadStore';
import { useAgentChat } from '../chat/useAgentChat';
import type { Attachment } from '../chat/types';

const SHORTCUTS = [
  { to: '/agent/project', label: 'Project', hint: 'Chapters 1–5', Icon: PenLine },
  { to: '/humanize', label: 'Humanize', hint: 'Rewrite in your style', Icon: FileText },
  { to: '/explore', label: 'Explore', hint: 'Everything Green does', Icon: Compass },
];

export function AgentScreen() {
  const { threadId } = useParams<{ threadId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const prefill = (location.state as { prefill?: string } | null)?.prefill ?? '';
  const { isAuthenticated, user } = useAuth();
  const { showAuthModal } = useAuthModal();
  const { statuses } = useProject();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [remoteSeen, setRemoteSeen] = useState(false);
  const seen = hasChatted() || remoteSeen;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const autoOpened = useRef(new Set<string>());

  // Someone who chatted on another device should not see the intro cards either.
  useEffect(() => {
    if (!user || hasChatted()) return;
    listThreads(user.id)
      .then((t) => {
        if (t.length) {
          markChatted();
          setRemoteSeen(true);
        }
      })
      .catch(() => {});
  }, [user]);

  const onThreadCreated = useCallback((id: string) => navigate(`/agent/${id}`, { replace: true }), [navigate]);
  const chat = useAgentChat(threadId, onThreadCreated);
  const { messages, loading, loadError, busy } = chat;

  const parsed = useMemo(() => parseThread(messages), [messages]);
  const artifacts = useMemo(() => {
    const all: Artifact[] = [];
    parsed.forEach((segs) => segs.forEach((sg) => sg.kind === 'artifact' && all.push(sg.artifact)));
    return all;
  }, [parsed]);
  const openArtifact = artifacts.find((a) => a.key === openKey) ?? null;

  // On wide screens, open the panel as soon as an artifact starts writing so the code appears live.
  useEffect(() => {
    const live = artifacts.find((a) => !a.complete);
    if (live && !autoOpened.current.has(live.key) && window.matchMedia('(min-width: 1024px)').matches) {
      autoOpened.current.add(live.key);
      setOpenKey(live.key);
    }
  }, [artifacts]);
  // A different chat starts with the panel closed.
  useEffect(() => setOpenKey(null), [threadId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const projectContext = CHAPTERS.map((c) => `${c.n}. ${c.title}: ${STATUS_LABEL[statuses[c.n]]}`).join('; ');

  const send = (text: string, files: Attachment[]) => {
    if (!isAuthenticated) {
      showAuthModal({
        title: 'Sign in to chat with Green AI',
        description: 'Your chats and memory are saved to your account. Create a free account to continue.',
      });
      return;
    }
    void chat.send(text, files, projectContext);
  };

  const inThread = Boolean(threadId) || messages.length > 0;

  const newChat = (
    <div className="flex items-center gap-2">
      {inThread && (
        <Link to="/agent" aria-label="New chat" className="grid h-12 w-12 place-items-center rounded-full border border-line bg-surface text-fg transition hover:bg-surface-2">
          <SquarePen className="h-5 w-5" />
        </Link>
      )}
      <AccountMenu />
    </div>
  );

  if (inThread) {
    const lastId = messages[messages.length - 1]?.id;
    return (
      <div className="flex h-full">
        <div className={`flex h-full min-w-0 flex-1 flex-col ${openArtifact ? 'lg:max-w-[46%]' : ''}`}>
          <ScreenHeader title={chat.title || 'Chat'} subtitle={busy ? 'Working…' : undefined} action={newChat} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-xl space-y-4 px-4 pb-4">
              {loading && <p className="text-sm text-muted">Loading…</p>}
              {loadError && <p className="rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">{loadError}</p>}
              {messages.map((m) => (
                <MessageView
                  key={m.id}
                  message={m}
                  segments={parsed.get(m.id) ?? []}
                  openKey={openKey}
                  onOpenArtifact={(a) => setOpenKey(a.key)}
                  isLast={m.id === lastId}
                  onApprove={(d) => void chat.decide(true, d)}
                  onDecline={() => void chat.decide(false)}
                  onRetry={() => void chat.retry()}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          </div>
          <Composer busy={busy} onSend={send} onStop={chat.stop} />
        </div>
        {openArtifact && (
          <aside className="fixed inset-0 z-[60] bg-bg lg:static lg:z-auto lg:w-[54%] lg:shrink-0 lg:border-l lg:border-line">
            <ArtifactPanel artifact={openArtifact} onClose={() => setOpenKey(null)} />
          </aside>
        )}
      </div>
    );
  }

  if (seen) {
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Agent" action={newChat} />
        <div className="grid min-h-0 flex-1 place-items-center px-4">
          <div className="flex flex-col items-center gap-4 text-center animate-fadeIn">
            <span className="relative grid h-16 w-16 place-items-center rounded-3xl bg-accent/15 text-accent-ink">
              <span className="absolute inset-0 rounded-3xl bg-accent/20 animate-ping-slow" />
              <Leaf className="relative h-8 w-8" />
            </span>
            <p className="text-2xl font-semibold tracking-tight">What&apos;s on your mind?</p>
          </div>
        </div>
        <Composer initial={prefill} busy={busy} onSend={send} onStop={chat.stop} />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Agent" subtitle="Give Green AI a task" action={newChat} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl space-y-6 px-4 pb-4 animate-fadeIn">
          <div className="grid grid-cols-3 gap-3">
            {SHORTCUTS.map(({ to, label, hint, Icon }) => (
              <Link key={to} to={to}>
                <Card className="flex h-full flex-col gap-2 p-4 transition hover:bg-surface-2">
                  <Icon className="h-5 w-5 text-accent-ink" />
                  <div>
                    <p className="text-sm font-semibold">{label}</p>
                    <p className="text-xs text-muted">{hint}</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-muted">Try a task</p>
            <div className="space-y-2">
              {SAMPLE_TASKS.map((t) => (
                <button key={t} type="button" onClick={() => send(t, [])} className="w-full rounded-2xl border border-line bg-surface p-4 text-left text-[15px] transition hover:bg-surface-2">
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Composer initial={prefill} busy={busy} onSend={send} onStop={chat.stop} />
    </div>
  );
}
