import { useCallback, useEffect, useRef, useState } from 'react';
import { streamAgent, type AgentRequest } from './agentApi';
import { readEnabledTools } from '../connectors/catalog';
import type { AgentEvent, AgentRun, AgentStep, ToolId } from './types';

export const TOOL_LABEL: Record<ToolId, string> = {
  web: 'Web search',
  scholar: 'Scholar search',
  memory: 'Memory',
  draft: 'Draft',
  gmail: 'Gmail',
  docs: 'Google Docs',
  zotero: 'Zotero',
  calendar: 'Calendar',
  pdf: 'PDF',
  notion: 'Notion',
  image: 'Image',
};

const emptyRun = (task: string): AgentRun => ({
  runId: null,
  task,
  steps: [],
  approval: null,
  drafts: [],
  sources: [],
  answer: '',
  state: 'running',
  error: '',
});

function applyEvent(run: AgentRun, e: AgentEvent): AgentRun {
  switch (e.type) {
    case 'run':
      return { ...run, runId: e.runId };
    case 'plan':
      return {
        ...run,
        steps: e.steps.map((s) => ({ id: s.id, title: s.title, tool: s.tool, status: 'waiting', detail: `${TOOL_LABEL[s.tool] ?? s.tool} · waiting` })),
      };
    case 'step': {
      const existing = run.steps.findIndex((s) => s.id === e.id);
      // Adopt the first waiting plan step that uses the same tool, else append.
      const adopt = existing === -1 ? run.steps.findIndex((s) => s.status === 'waiting' && s.tool === e.tool) : -1;
      const idx = existing !== -1 ? existing : adopt;
      if (idx === -1) {
        const step: AgentStep = { id: e.id, title: e.title, tool: e.tool, status: e.status, detail: e.detail };
        return { ...run, steps: [...run.steps, step] };
      }
      const steps = run.steps.map((s, i) => (i === idx ? { ...s, id: e.id, status: e.status, detail: e.detail } : s));
      return { ...run, steps };
    }
    case 'approval':
      return { ...run, approval: e.approval, state: 'awaiting_approval' };
    case 'draft':
      return { ...run, drafts: [...run.drafts, e.draft] };
    case 'sources': {
      const merged = [...run.sources];
      for (const item of e.items) if (!merged.some((x) => x.url === item.url)) merged.push(item);
      return { ...run, sources: merged };
    }
    case 'text':
      return { ...run, answer: e.text };
    case 'done':
      return { ...run, state: 'done', approval: null };
    case 'error':
      return { ...run, state: 'error', error: e.message, approval: null };
  }
}

export function useAgentRun() {
  const [run, setRun] = useState<AgentRun | null>(null);
  const runRef = useRef<AgentRun | null>(null);
  runRef.current = run;
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const execute = useCallback(async (body: AgentRequest) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let finished = false;
    try {
      await streamAgent(
        { ...body, tools: readEnabledTools() },
        (e) => {
          if (e.type === 'done' || e.type === 'error' || e.type === 'approval') finished = true;
          setRun((r) => (r ? applyEvent(r, e) : r));
        },
        ctrl.signal
      );
      if (!finished && !ctrl.signal.aborted) {
        setRun((r) => (r && r.state === 'running' ? { ...r, state: 'error', error: 'The connection was lost before the agent finished.' } : r));
      }
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setRun((r) => (r ? { ...r, state: 'error', error: message, approval: null } : r));
    }
  }, []);

  const start = useCallback(
    (task: string, project?: string) => {
      setRun(emptyRun(task));
      void execute({ task, context: { project } });
    },
    [execute]
  );

  const decide = useCallback(
    (approved: boolean, draft?: string) => {
      const r = runRef.current;
      if (!r?.runId) return;
      setRun({ ...r, approval: null, state: 'running' });
      void execute({ runId: r.runId, approval: { approved, draft } });
    },
    [execute]
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    setRun((r) => (r && r.state === 'running' ? { ...r, state: 'error', error: 'Stopped.' } : r));
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setRun(null);
  }, []);

  return { run, start, decide, stop, reset };
}
