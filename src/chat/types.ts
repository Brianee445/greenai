import type { AgentStep, ApprovalRequest, Draft, Source } from '../agent/types';

export interface ArchiveEntry {
  path: string;
  size: number;
  text?: string; // only readable text files
}

export interface Attachment {
  name: string;
  kind: 'text' | 'image';
  source?: 'text' | 'pdf' | 'docx' | 'zip' | 'image';
  entries?: ArchiveEntry[]; // zip contents, for the preview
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
  attachments?: Attachment[]; // this session only; not stored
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

export type ChatMode = '' | 'companion' | 'humanize';
