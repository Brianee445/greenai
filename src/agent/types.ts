export type StepStatus = 'waiting' | 'running' | 'done' | 'error';
export type ToolId = 'web' | 'scholar' | 'memory' | 'draft' | 'image' | 'gmail' | 'docs' | 'zotero' | 'calendar' | 'pdf' | 'notion';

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
  channel: 'email' | 'telegram';
  to: string;
  subject: string;
  body: string;
}

/** Events streamed by supabase/functions/v1-agent-run */
export type AgentEvent =
  | { type: 'run'; runId: string }
  | { type: 'delta'; text: string }
  | { type: 'plan'; steps: { id: string; title: string; tool: ToolId }[] }
  | { type: 'step'; id: string; tool: ToolId; title: string; status: StepStatus; detail: string }
  | { type: 'approval'; approval: ApprovalRequest }
  | { type: 'draft'; draft: Draft }
  | { type: 'image'; url: string }
  | { type: 'sources'; items: Source[] }
  | { type: 'done' }
  | { type: 'error'; message: string };
