import { useState } from 'react';
import type { ApprovalRequest } from './types';

export function ApprovalCard({
  request,
  onApprove,
  onDecline,
}: {
  request: ApprovalRequest;
  onApprove: (draft: string | undefined) => void;
  onDecline: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(request.draft ?? '');

  return (
    <div className="rounded-2xl border-2 border-accent/70 bg-surface p-4">
      <p className="text-lg font-semibold">{request.title}</p>
      <p className="mt-1 text-[15px] text-muted">{request.summary}</p>

      {editing && (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={6}
          aria-label="Draft"
          className="mt-3 w-full resize-none rounded-xl border border-line bg-surface-2 p-3 text-sm text-fg outline-none focus:ring-2 focus:ring-accent"
        />
      )}

      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={() => onApprove(request.draft ? draft : undefined)}
          className="h-12 rounded-full bg-accent px-7 font-semibold text-on-accent transition hover:bg-accent-hover"
        >
          Approve
        </button>
        {request.draft !== undefined && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="h-12 rounded-full border border-accent/60 px-6 font-semibold text-accent-ink transition hover:bg-accent/10"
          >
            {editing ? 'Done editing' : 'Edit draft'}
          </button>
        )}
        <button type="button" onClick={onDecline} className="h-12 rounded-full px-4 text-sm font-medium text-muted transition hover:text-fg">
          Decline
        </button>
      </div>
    </div>
  );
}
