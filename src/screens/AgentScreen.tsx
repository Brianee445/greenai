import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUp, Copy, ExternalLink, FileText, MessageSquare, Mic, PenLine, Plus, Square } from 'lucide-react';
import { Card, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { StepCard } from '../agent/StepCard';
import { ApprovalCard } from '../agent/ApprovalCard';
import { SAMPLE_TASKS } from '../agent/sampleRun';
import { useAgentRun } from '../agent/useAgentRun';
import type { Draft } from '../agent/types';
import { useAuth } from '../auth/hooks/useAuth';
import { useAuthModal } from '../auth/providers/AuthModalProvider';
import { CHAPTERS, STATUS_LABEL, useProject } from '../project/useProject';

function DraftCard({ draft }: { draft: Draft }) {
  const [copied, setCopied] = useState(false);
  const text = draft.subject ? `Subject: ${draft.subject}\n\n${draft.body}` : draft.body;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">
          Draft {draft.channel === 'email' ? 'email' : 'message'} to {draft.to} · not sent
        </p>
        <button type="button" onClick={copy} className="flex items-center gap-1.5 text-sm font-medium text-accent-ink">
          <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {draft.subject && <p className="mt-2 font-semibold">{draft.subject}</p>}
      <p className="mt-1 whitespace-pre-wrap text-[15px] leading-snug">{draft.body}</p>
    </Card>
  );
}

export function AgentScreen() {
  const location = useLocation();
  const prefill = (location.state as { prefill?: string } | null)?.prefill ?? '';
  const { isAuthenticated } = useAuth();
  const { showAuthModal } = useAuthModal();
  const { statuses } = useProject();
  const { run, start, decide, stop, reset } = useAgentRun();
  const [input, setInput] = useState(prefill);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [run]);

  const projectContext = CHAPTERS.map((c) => `${c.n}. ${c.title}: ${STATUS_LABEL[statuses[c.n]]}`).join('; ');
  const running = run?.state === 'running';

  const submit = (task: string) => {
    const text = task.trim();
    if (!text || running) return;
    if (!isAuthenticated) {
      showAuthModal({
        title: 'Sign in to use the agent',
        description: 'The agent saves your memory and runs tasks on your account. Create a free account to continue.',
      });
      return;
    }
    setInput('');
    start(text, projectContext);
  };

  const inputBar = (
    <div className="px-4 pb-3 pt-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
        className="mx-auto flex max-w-xl items-center gap-2 rounded-full border border-line bg-surface p-2"
      >
        <button type="button" disabled aria-label="Attach (coming soon)" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line text-fg opacity-60">
          <Plus className="h-5 w-5" />
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Give Green AI a task"
          aria-label="Task"
          disabled={running}
          className="min-w-0 flex-1 bg-transparent px-2 text-base text-fg outline-none placeholder:text-muted disabled:opacity-60"
        />
        <button type="button" disabled aria-label="Voice (coming soon)" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line text-fg opacity-60">
          <Mic className="h-5 w-5" />
        </button>
        {running ? (
          <button type="button" onClick={stop} aria-label="Stop" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover">
            <Square className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Send"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover disabled:opacity-50"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        )}
      </form>
    </div>
  );

  if (run) {
    const subtitle =
      run.state === 'running' ? 'Working…' : run.state === 'awaiting_approval' ? 'Waiting for you' : run.state === 'done' ? 'Finished' : 'Stopped';
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Agent at work" subtitle={subtitle} onBack={reset} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-xl space-y-3 px-4 pb-4">
            <div className="ml-auto max-w-[88%] rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[15px]">{run.task}</div>

            {run.steps.length > 0 && <p className="pt-2 text-[15px] text-muted">My plan</p>}
            {run.steps.map((s) => (
              <StepCard key={s.id} step={s} />
            ))}
            {running && run.steps.length === 0 && <p className="text-sm text-muted">Thinking…</p>}

            {run.approval && (
              <ApprovalCard request={run.approval} onApprove={(draft) => decide(true, draft)} onDecline={() => decide(false)} />
            )}

            {run.drafts.map((d, i) => (
              <DraftCard key={i} draft={d} />
            ))}

            {run.answer && (
              <Card className="p-4">
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{run.answer}</p>
              </Card>
            )}

            {run.sources.length > 0 && (
              <Card className="p-4">
                <p className="mb-2 text-sm font-medium text-muted">Sources</p>
                <ul className="space-y-2">
                  {run.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 text-sm text-accent-ink hover:underline">
                        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="break-words">{s.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted">Open each source to check it yourself before you cite it.</p>
              </Card>
            )}

            {run.state === 'error' && (
              <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
                <p>{run.error || 'Something went wrong.'}</p>
                <button type="button" onClick={() => start(run.task, projectContext)} className="mt-2 font-semibold underline">
                  Try again
                </button>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>
        {inputBar}
      </div>
    );
  }

  const shortcuts = [
    { to: '/agent/project', label: 'Project', hint: 'Chapters 1–5', Icon: PenLine },
    { to: '/humanize', label: 'Humanize', hint: 'Rewrite in your style', Icon: FileText },
    { to: '/chat', label: 'Quick chat', hint: 'Plain conversation', Icon: MessageSquare },
  ];

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Agent" subtitle="Give Green AI a task" action={<AccountMenu />} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl space-y-6 px-4 pb-4">
          <div className="grid grid-cols-3 gap-3">
            {shortcuts.map(({ to, label, hint, Icon }) => (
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
                <button
                  key={t}
                  type="button"
                  onClick={() => setInput(t)}
                  className="w-full rounded-2xl border border-line bg-surface p-4 text-left text-[15px] transition hover:bg-surface-2"
                >
                  {t}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">Gmail, Docs, Calendar and Zotero aren&apos;t connected yet, so the agent can research and draft but not read or send from those apps.</p>
          </div>
        </div>
      </div>
      {inputBar}
    </div>
  );
}
