import { useCallback, useState } from 'react';

export type ChapterStatus =
  | 'not_started'
  | 'outline_ready'
  | 'drafting'
  | 'draft_saved'
  | 'needs_corrections';

export const CHAPTERS = [
  { n: 1, title: 'Introduction' },
  { n: 2, title: 'Literature review' },
  { n: 3, title: 'Methodology' },
  { n: 4, title: 'Data analysis' },
  { n: 5, title: 'Summary and conclusion' },
] as const;

export const STATUS_LABEL: Record<ChapterStatus, string> = {
  not_started: 'Not started',
  outline_ready: 'Outline ready',
  drafting: 'Drafting',
  draft_saved: 'Draft saved',
  needs_corrections: 'Corrections to fix',
};

const WEIGHT: Record<ChapterStatus, number> = {
  not_started: 0,
  outline_ready: 0.2,
  drafting: 0.4,
  needs_corrections: 0.6,
  draft_saved: 1,
};

type State = Record<number, ChapterStatus>;
const KEY = 'greenai-project';
const initial = (): State => Object.fromEntries(CHAPTERS.map((c) => [c.n, 'not_started'])) as State;

function read(): State {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { ...initial(), ...(JSON.parse(raw) as State) };
  } catch {
    /* ignore */
  }
  return initial();
}

export function useProject() {
  const [statuses, setStatuses] = useState<State>(read);

  const setStatus = useCallback((n: number, status: ChapterStatus) => {
    setStatuses((prev) => {
      const next = { ...prev, [n]: status };
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const progress = CHAPTERS.reduce((sum, c) => sum + WEIGHT[statuses[c.n]], 0) / CHAPTERS.length;
  const drafted = CHAPTERS.filter((c) => statuses[c.n] === 'draft_saved').length;

  // First chapter that is not finished - target for "Continue writing"
  const next = CHAPTERS.find((c) => statuses[c.n] !== 'draft_saved') ?? CHAPTERS[CHAPTERS.length - 1];

  return { statuses, setStatus, progress, drafted, next };
}
