export type StepStatus = 'waiting' | 'running' | 'done' | 'error';
export type ToolId = 'web' | 'scholar' | 'memory' | 'draft' | 'gmail' | 'docs' | 'zotero' | 'calendar' | 'pdf' | 'notion' | 'image';

export interface AgentStep {
  id: string;
  title: string;
  tool: ToolId;
  status: StepStatus;
  detail: string;
}

export interface ApprovalRequest {
  id: string;
  title: string;
  summary: string;
  draft?: string;
}

export interface Source {
  title: string;
  url: string;
}

export interface Draft {
  channel: 'email' | 'whatsapp';
  to: string;
  subject: string;
  body: string;
}

export interface AgentRun {
  runId: string | null;
  task: string;
  steps: AgentStep[];
  approval: ApprovalRequest | null;
  drafts: Draft[];
  sources: Source[];
  answer: string;
  state: 'running' | 'awaiting_approval' | 'done' | 'error';
  error: string;
}

/** Events streamed by supabase/functions/v1-agent-run */
export type AgentEvent =
  | { type: 'run'; runId: string }
  | { type: 'plan'; steps: { id: string; title: string; tool: ToolId }[] }
  | { type: 'step'; id: string; tool: ToolId; title: string; status: StepStatus; detail: string }
  | { type: 'approval'; approval: ApprovalRequest }
  | { type: 'draft'; draft: Draft }
  | { type: 'sources'; items: Source[] }
  | { type: 'text'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };
