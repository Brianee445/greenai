import { useState } from 'react';
import { Copy, ExternalLink, FileText } from 'lucide-react';
import { Card } from '../shell/ui';
import { StepCard } from '../agent/StepCard';
import { ApprovalCard } from '../agent/ApprovalCard';
import type { Draft } from '../agent/types';
import { ThinkingIndicator } from './ThinkingIndicator';
import { Markdown } from './Markdown';
import type { ChatMessage } from './types';

function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };
  return { copied, copy };
}

function DraftCard({ draft }: { draft: Draft }) {
  const text = draft.subject ? `Subject: ${draft.subject}\n\n${draft.body}` : draft.body;
  const { copied, copy } = useCopy(text);
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Draft {draft.channel === 'email' ? 'email' : 'Telegram message'} to {draft.to} · not sent
        </p>
        <button type="button" onClick={copy} className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-accent-ink">
          <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {draft.subject && <p className="mt-2 font-semibold">{draft.subject}</p>}
      <p className="mt-1 whitespace-pre-wrap text-[15px] leading-snug">{draft.body}</p>
    </Card>
  );
}

export function MessageView({
  message,
  isLast,
  onApprove,
  onDecline,
  onRetry,
}: {
  message: ChatMessage;
  isLast: boolean;
  onApprove: (draft: string | undefined) => void;
  onDecline: () => void;
  onRetry: () => void;
}) {
  const { copied, copy } = useCopy(message.text);

  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[88%] space-y-2 animate-popIn">
        {message.attachmentNames && message.attachmentNames.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {message.attachmentNames.map((n, i) => (
              <span key={i} className="flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{n}</span>
              </span>
            ))}
          </div>
        )}
        {message.text && (
          <div className="whitespace-pre-wrap break-words rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[15px]">{message.text}</div>
        )}
      </div>
    );
  }

  const running = message.status === 'running';
  const steps = message.steps ?? [];

  return (
    <div className="space-y-3 animate-fadeIn">
      {steps.map((s) => (
        <StepCard key={s.id} step={s} />
      ))}

      {(message.images ?? []).map((url) => (
        <img key={url} src={url} alt="Generated" className="max-h-96 w-full rounded-2xl border border-line object-contain" />
      ))}

      {message.text && <Markdown text={message.text} />}
      {running && !message.approval && <ThinkingIndicator compact={Boolean(message.text) || steps.length > 0} />}

      {message.approval && (
        <ApprovalCard key={message.approval.id} request={message.approval} onApprove={onApprove} onDecline={onDecline} />
      )}

      {(message.drafts ?? []).map((d, i) => (
        <DraftCard key={i} draft={d} />
      ))}

      {(message.sources ?? []).length > 0 && (
        <Card className="p-4">
          <p className="mb-2 text-sm font-medium text-muted">Sources</p>
          <ul className="space-y-2">
            {(message.sources ?? []).map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 text-sm text-accent-ink hover:underline">
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="break-words">{s.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {message.status === 'error' && (
        <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
          <p>{message.error || 'Something went wrong.'}</p>
          {isLast && (
            <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">
              Try again
            </button>
          )}
        </div>
      )}
      {message.status === 'stopped' && <p className="text-sm text-muted">Stopped.</p>}

      {message.status === 'done' && message.text && (
        <button type="button" onClick={copy} className="flex items-center gap-1.5 text-xs font-medium text-muted hover:text-fg">
          <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
        </button>
      )}
    </div>
  );
}
