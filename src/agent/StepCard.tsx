import { BookOpen, Brain, Calendar, Check, FileText, Globe, Image, Loader2, Mail, PenLine, Search, StickyNote, X, type LucideIcon } from 'lucide-react';
import type { AgentStep, ToolId } from './types';

const TOOL_ICON: Record<ToolId, LucideIcon> = {
  memory: Brain,
  draft: PenLine,
  gmail: Mail,
  docs: FileText,
  scholar: Search,
  zotero: BookOpen,
  calendar: Calendar,
  web: Globe,
  pdf: FileText,
  notion: StickyNote,
  image: Image,
};

export function StepCard({ step }: { step: AgentStep }) {
  const ToolIcon = TOOL_ICON[step.tool];
  const tile =
    step.status === 'done'
      ? 'bg-accent/15 text-accent-ink'
      : step.status === 'error'
        ? 'bg-danger/15 text-danger'
        : 'bg-surface-2 text-accent-ink';

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
      <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tile}`}>
        {step.status === 'done' ? (
          <Check className="h-5 w-5" />
        ) : step.status === 'error' ? (
          <X className="h-5 w-5" />
        ) : step.status === 'running' ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <ToolIcon className="h-5 w-5 text-muted" />
        )}
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{step.title}</p>
        <p className="truncate text-sm text-muted">{step.detail}</p>
      </div>
    </div>
  );
}
