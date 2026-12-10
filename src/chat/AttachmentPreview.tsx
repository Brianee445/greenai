import { useState } from 'react';
import { FileArchive, FileText, X } from 'lucide-react';
import type { Attachment } from './types';

function Preview({ file, onClose }: { file: Attachment; onClose: () => void }) {
  const entries = file.entries;
  const [sel, setSel] = useState(() => entries?.findIndex((e) => e.text) ?? -1);
  const picked = entries && sel >= 0 ? entries[sel] : undefined;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-3 animate-fadeIn" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Preview of ${file.name}`}>
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-bg animate-popIn" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <p className="min-w-0 flex-1 truncate font-semibold">{file.name}</p>
          <button type="button" onClick={onClose} aria-label="Close preview" className="grid h-9 w-9 place-items-center rounded-full border border-line hover:bg-surface-2">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {file.kind === 'image' && file.preview ? (
            <img src={file.preview} alt={file.name} className="mx-auto max-h-[70vh] object-contain p-3" />
          ) : entries ? (
            <div className="flex min-h-[50vh] flex-col md:flex-row">
              <ul className="max-h-48 shrink-0 overflow-auto border-b border-line p-2 text-sm md:max-h-none md:w-64 md:border-b-0 md:border-r">
                {entries.map((e, i) => (
                  <li key={e.path}>
                    <button
                      type="button"
                      onClick={() => setSel(i)}
                      disabled={!e.text}
                      className={`w-full truncate rounded-lg px-2 py-1.5 text-left font-mono text-xs ${i === sel ? 'bg-accent/15 text-accent-ink' : e.text ? 'hover:bg-surface-2' : 'text-muted'}`}
                      title={e.path}
                    >
                      {e.path}
                    </button>
                  </li>
                ))}
              </ul>
              <pre className="min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs">{picked?.text ?? 'Select a text file to read it. Binary files are listed but not read.'}</pre>
            </div>
          ) : (
            <pre className="whitespace-pre-wrap break-words p-4 text-sm">{file.text}</pre>
          )}
        </div>
      </div>
    </div>
  );
}

/** A file chip that opens a preview when we still have the file (this session). */
export function AttachmentChip({ name, file, onRemove }: { name: string; file?: Attachment; onRemove?: () => void }) {
  const [open, setOpen] = useState(false);
  const Icon = file?.source === 'zip' ? FileArchive : FileText;
  const body = (
    <>
      {file?.preview ? <img src={file.preview} alt="" className="h-5 w-5 rounded object-cover" /> : <Icon className="h-3.5 w-3.5 shrink-0 text-muted" />}
      <span className="truncate">{name}</span>
    </>
  );
  return (
    <>
      <span className="flex max-w-full items-center gap-1 rounded-full border border-line bg-surface py-1 pl-3 pr-1.5 text-xs">
        {file ? (
          <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 items-center gap-2 hover:text-accent-ink" aria-label={`Preview ${name}`}>
            {body}
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-2">{body}</span>
        )}
        {onRemove ? (
          <button type="button" aria-label={`Remove ${name}`} onClick={onRemove} className="grid h-5 w-5 place-items-center rounded-full text-muted hover:text-fg">
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="w-1.5" />
        )}
      </span>
      {open && file && <Preview file={file} onClose={() => setOpen(false)} />}
    </>
  );
}
