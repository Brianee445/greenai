import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, OutlineButton, PrimaryButton, ScreenHeader, Screen, useGoBack } from '../shell/ui';
import { useUserMemory } from '../memory/useUserMemory';
import { CHAPTERS, STATUS_LABEL, useProject, type ChapterStatus } from '../project/useProject';

export function ProjectScreen() {
  const navigate = useNavigate();
  const back = useGoBack('/agent');
  const { memory } = useUserMemory();
  const { statuses, setStatus, progress, drafted, next } = useProject();
  const [open, setOpen] = useState<number | null>(null);

  const topic = memory.projectTopic.trim();
  const toAgent = (prefill: string) => navigate('/agent', { state: { prefill } });
  const about = topic ? ` on "${topic}"` : '';

  return (
    <Screen>
      <ScreenHeader title="Project" subtitle="Chapter 1–5" onBack={back} />
      <div className="space-y-3 px-4">
        <Card className="p-4">
          {topic ? (
            <p className="text-lg font-semibold">{topic}</p>
          ) : (
            <Link to="/memory" className="text-lg font-semibold text-accent-ink">
              Add your project topic
            </Link>
          )}
          <p className="text-[15px] text-muted">
            {drafted} of {CHAPTERS.length} chapters drafted
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </Card>

        {CHAPTERS.map((c) => {
          const status = statuses[c.n];
          const isOpen = open === c.n;
          return (
            <Card key={c.n}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : c.n)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-4 p-4 text-left"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-accent/60 text-lg font-semibold text-accent-ink">
                  {c.n}
                </span>
                <span>
                  <span className="block font-semibold">{c.title}</span>
                  <span className="block text-[15px] text-muted">{STATUS_LABEL[status]}</span>
                </span>
              </button>
              {isOpen && (
                <div className="flex flex-wrap gap-2 border-t border-line p-4">
                  {(Object.keys(STATUS_LABEL) as ChapterStatus[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(c.n, s)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        s === status ? 'border-accent bg-accent text-on-accent' : 'border-line text-muted hover:text-fg'
                      }`}
                    >
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              )}
            </Card>
          );
        })}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <OutlineButton className="h-14" onClick={() => toAgent(`Draft a questionnaire for my project${about}.`)}>
            Questionnaire
          </OutlineButton>
          <OutlineButton className="h-14" onClick={() => toAgent(`Build the data tables for Chapter 4 of my project${about}.`)}>
            Data tables
          </OutlineButton>
        </div>
        <PrimaryButton onClick={() => toAgent(`Continue writing Chapter ${next.n} (${next.title}) of my project${about}.`)}>
          Continue writing
        </PrimaryButton>
      </div>
    </Screen>
  );
}
