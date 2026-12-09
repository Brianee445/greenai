import { useRef, useState } from 'react';
import { ArrowUp, FileText, Plus, Square, X } from 'lucide-react';
import { ACCEPT, readAttachment } from './files';
import type { Attachment } from './types';

export function Composer({
  initial = '',
  busy,
  onSend,
  onStop,
}: {
  initial?: string;
  busy: boolean;
  onSend: (text: string, files: Attachment[]) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState(initial);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const canSend = !busy && (text.trim().length > 0 || files.length > 0);

  const submit = () => {
    if (!canSend) return;
    onSend(text.trim(), files);
    setText('');
    setFiles([]);
    setError('');
    if (taRef.current) taRef.current.style.height = 'auto';
  };

  const pick = async (list: FileList | null) => {
    if (!list) return;
    setError('');
    for (const f of Array.from(list)) {
      if (files.length >= 3) {
        setError('You can attach up to 3 files.');
        break;
      }
      try {
        const a = await readAttachment(f);
        setFiles((prev) => (prev.length >= 3 ? prev : [...prev, a]));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not attach that file.');
      }
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="px-4 pb-3 pt-2">
      <div className="mx-auto max-w-xl">
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {files.map((f, i) => (
              <span key={i} className="flex max-w-full items-center gap-2 rounded-full border border-line bg-surface py-1 pl-3 pr-1.5 text-xs">
                {f.preview ? <img src={f.preview} alt="" className="h-5 w-5 rounded object-cover" /> : <FileText className="h-3.5 w-3.5 shrink-0 text-muted" />}
                <span className="truncate">{f.name}</span>
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((p) => p.filter((_, j) => j !== i))} className="grid h-5 w-5 place-items-center rounded-full text-muted hover:text-fg">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
        {error && <p role="alert" className="mb-2 text-xs text-danger">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-end gap-2 rounded-[28px] border border-line bg-surface p-2"
        >
          <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => void pick(e.target.files)} />
          <button type="button" aria-label="Attach a file" onClick={() => fileRef.current?.click()} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line text-fg transition hover:bg-surface-2">
            <Plus className="h-5 w-5" />
          </button>
          <textarea
            ref={taRef}
            value={text}
            rows={1}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Converse with Green"
            aria-label="Message"
            className="max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2 py-3 text-base text-fg outline-none placeholder:text-muted"
          />
          {busy ? (
            <button type="button" onClick={onStop} aria-label="Stop" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover">
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button type="submit" disabled={!canSend} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover disabled:opacity-50">
              <ArrowUp className="h-5 w-5" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
