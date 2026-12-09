import type { AgentStep, ApprovalRequest, Draft, Source } from '../agent/types';

export interface Attachment {
  name: string;
  kind: 'text' | 'image';
  text?: string;
  mime?: string;
  data?: string; // base64, no prefix
  preview?: string; // data URI for image chips
}

export type MessageStatus = 'running' | 'awaiting_approval' | 'done' | 'error' | 'stopped';

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  createdAt: number;
  // user
  attachmentNames?: string[];
  // agent
  status?: MessageStatus;
  steps?: AgentStep[];
  sources?: Source[];
  drafts?: Draft[];
  images?: string[];
  approval?: ApprovalRequest | null;
  runId?: string | null;
  error?: string;
}

export interface ThreadSummary {
  id: string;
  title: string;
  updatedAt: number;
}
