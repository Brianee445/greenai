import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUp, FileText, MessageSquare, Mic, PenLine, Plus } from 'lucide-react';
import { Card, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { StepCard } from '../agent/StepCard';
import { ApprovalCard } from '../agent/ApprovalCard';
import { SAMPLE_APPROVAL, SAMPLE_TASKS, createSampleRun, setStepStatus } from '../agent/sampleRun';
import type { AgentRun } from '../agent/types';

export function AgentScreen() {
  const location = useLocation();
  const prefill = (location.state as { prefill?: string } | null)?.prefill ?? '';
  const [input, setInput] = useState(prefill);
  const [run, setRun] = useState<AgentRun | null>(null);
  const timers = useRef<number[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [run]);

  const start = (task: string) => {
    const text = task.trim();
    if (!text) return;
    clearTimers();
    setInput('');
    setRun({ ...createSampleRun(text), state: 'running' });
    later(() => setRun((r) => r && { ...r, steps: setStepStatus(r.steps, 'read-email', 'running') }), 500);
    later(() => setRun((r) => r && { ...r, steps: setStepStatus(setStepStatus(r.steps, 'read-email', 'done'), 'open-project', 'running') }), 1200);
    later(
      () =>
        setRun((r) =>
          r && {
            ...r,
            steps: setStepStatus(setStepStatus(r.steps, 'open-project', 'done'), 'find-sources', 'running'),
            approval: SAMPLE_APPROVAL,
            state: 'awaiting_approval',
          }
        ),
      1900
    );
  };

  const approve = () => {
    setRun((r) => r && { ...r, approval: null, state: 'running' });
    later(() => setRun((r) => r && { ...r, steps: setStepStatus(setStepStatus(r.steps, 'find-sources', 'done'), 'add-refs', 'running') }), 700);
    later(() => setRun((r) => r && { ...r, steps: setStepStatus(r.steps, 'add-refs', 'done'), state: 'done' }), 1500);
  };

  const reset = () => {
    clearTimers();
    setRun(null);
  };

  const inputBar = (
    <div className="px-4 pb-3 pt-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(input);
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
          className="min-w-0 flex-1 bg-transparent px-2 text-base text-fg outline-none placeholder:text-muted"
        />
        <button type="button" disabled aria-label="Voice (coming soon)" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line text-fg opacity-60">
          <Mic className="h-5 w-5" />
        </button>
        <button
          type="submit"
          disabled={!input.trim()}
          aria-label="Send"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover disabled:opacity-50"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      </form>
    </div>
  );

  if (run) {
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Agent at work" subtitle="Sample task" onBack={reset} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-xl space-y-3 px-4 pb-4">
            <div className="ml-auto max-w-[88%] rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[15px]">{run.task}</div>
            <p className="pt-2 text-[15px] text-muted">My plan</p>
            {run.steps.map((s) => (
              <StepCard key={s.id} step={s} />
            ))}
            {run.approval && <ApprovalCard request={run.approval} onApprove={approve} />}
            {run.state === 'done' && (
              <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
                Sample run finished. Nothing was read, sent or saved.
              </p>
            )}
            {run.preview && (
              <p className="text-xs text-muted">Preview only. The agent engine and your connected apps arrive in the next update.</p>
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
          </div>
        </div>
      </div>
      {inputBar}
    </div>
  );
}
