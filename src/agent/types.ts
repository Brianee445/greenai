// Contract for the agent run. The streaming backend (next step) emits these shapes.
export type StepStatus = 'waiting' | 'running' | 'done' | 'error';
export type ToolId = 'gmail' | 'docs' | 'scholar' | 'zotero' | 'calendar' | 'web' | 'pdf' | 'notion' | 'image';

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

export interface AgentRun {
  id: string;
  task: string;
  steps: AgentStep[];
  approval: ApprovalRequest | null;
  state: 'planning' | 'running' | 'awaiting_approval' | 'done' | 'error';
  /** true while the run is a scripted preview, not real tool execution */
  preview: boolean;
}
