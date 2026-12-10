import { ChevronRight, FileCode2, FileText, Globe, Image as ImageIcon, Leaf } from 'lucide-react';
import type { Artifact } from './artifacts';

const ICON = { code: FileCode2, html: Globe, markdown: FileText, svg: ImageIcon } as const;
const LABEL = { code: 'Code', html: 'Web page', markdown: 'Document', svg: 'Graphic' } as const;
const VERB = { code: 'Writing code', html: 'Building the page', markdown: 'Writing the document', svg: 'Drawing the graphic' } as const;

export function ArtifactCard({ artifact, active, onOpen }: { artifact: Artifact; active: boolean; onOpen: () => void }) {
  const Icon = ICON[artifact.type];
  const lines = artifact.content ? artifact.content.split('\n').length : 0;

  if (!artifact.complete) {
    return (
      <button type="button" onClick={onOpen} className="relative w-full overflow-hidden rounded-2xl border border-accent/40 bg-accent/5 p-3 text-left animate-popIn">
        <span className="flex items-center gap-3">
          <span className="relative grid h-12 w-12 shrink-0 place-items-center">
            <span className="green-orbit absolute inset-0" />
            <span className="absolute inset-[3px] rounded-full bg-bg" />
            <Leaf className="green-bob relative h-6 w-6 text-accent-ink" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{artifact.title}</span>
            <span className="block truncate text-sm text-muted">
              Green is {VERB[artifact.type].toLowerCase()}<span className="dots" aria-hidden /> <span className="tabular-nums">{lines} lines</span>
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
        </span>
        <span className="work-bar mt-3 block h-1 w-full rounded-full bg-accent/10" aria-hidden />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition hover:bg-surface-2 animate-popIn ${active ? 'border-accent/60 bg-accent/5' : 'border-line bg-surface'}`}
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-ink">
        <Icon className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{artifact.title}</span>
        <span className="block truncate text-sm text-muted">
          {LABEL[artifact.type]} · {lines} lines{artifact.version > 1 ? ` · v${artifact.version}` : ''}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
    </button>
  );
}
