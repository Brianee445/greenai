import { ChevronRight, FileCode2, FileText, Globe, Image as ImageIcon, Loader2 } from 'lucide-react';
import type { Artifact } from './artifacts';

const ICON = { code: FileCode2, html: Globe, markdown: FileText, svg: ImageIcon } as const;
const LABEL = { code: 'Code', html: 'Web page', markdown: 'Document', svg: 'Graphic' } as const;

export function ArtifactCard({ artifact, active, onOpen }: { artifact: Artifact; active: boolean; onOpen: () => void }) {
  const Icon = ICON[artifact.type];
  const lines = artifact.content ? artifact.content.split('\n').length : 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition hover:bg-surface-2 animate-popIn ${active ? 'border-accent/60 bg-accent/5' : 'border-line bg-surface'}`}
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-ink">
        {artifact.complete ? <Icon className="h-6 w-6" /> : <Loader2 className="h-6 w-6 animate-spin" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{artifact.title}</span>
        <span className="block truncate text-sm text-muted">
          {artifact.complete ? `${LABEL[artifact.type]} · ${lines} lines${artifact.version > 1 ? ` · v${artifact.version}` : ''}` : `Writing ${artifact.filename} · ${lines} lines…`}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
    </button>
  );
}
