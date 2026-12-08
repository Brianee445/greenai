import type { AgentRun, AgentStep, StepStatus, ToolId } from './types';

interface SampleDef {
  id: string;
  title: string;
  tool: ToolId;
  detail: Record<StepStatus, string>;
}

const SAMPLE: SampleDef[] = [
  { id: 'read-email', title: 'Read email', tool: 'gmail', detail: { waiting: 'Gmail · waiting', running: 'Gmail · reading', done: 'Gmail · 3 corrections found', error: 'Gmail · failed' } },
  { id: 'open-project', title: 'Open project', tool: 'docs', detail: { waiting: 'Google Docs · waiting', running: 'Google Docs · opening', done: 'Google Docs · Chapter 2', error: 'Google Docs · failed' } },
  { id: 'find-sources', title: 'Find sources', tool: 'scholar', detail: { waiting: 'Scholar search · waiting', running: 'Scholar search · running', done: 'Scholar search · done', error: 'Scholar search · failed' } },
  { id: 'add-refs', title: 'Add references', tool: 'zotero', detail: { waiting: 'Zotero · APA · waiting', running: 'Zotero · APA · running', done: 'Zotero · APA · done', error: 'Zotero · failed' } },
];

export function createSampleRun(task: string): AgentRun {
  return {
    id: String(Date.now()),
    task,
    steps: SAMPLE.map((s) => ({ id: s.id, title: s.title, tool: s.tool, status: 'waiting', detail: s.detail.waiting })),
    approval: null,
    state: 'planning',
    preview: true,
  };
}

export function setStepStatus(steps: AgentStep[], id: string, status: StepStatus): AgentStep[] {
  const def = SAMPLE.find((s) => s.id === id);
  return steps.map((s) => (s.id === id ? { ...s, status, detail: def ? def.detail[status] : s.detail } : s));
}

export const SAMPLE_APPROVAL = {
  id: 'approve-reply',
  title: 'Approve before I continue',
  summary: 'Draft reply to your supervisor and set a meeting reminder.',
  draft: 'Dear Supervisor,\n\nThank you for your feedback. I have noted the corrections for Chapter 2 and will send the revised version shortly.\n\nKind regards',
};

export const SAMPLE_TASKS = [
  "Summarise my supervisor's email, fix Chapter 2 and remind me about our meeting.",
  'Find five recent papers on my topic and add APA references.',
  'Draft the methodology outline for my project.',
];
