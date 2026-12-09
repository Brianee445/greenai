import { useEffect, useRef, useState } from 'react';
import { ArrowUp, FileText, Globe, Image as ImageIcon, Mic, MoreVertical, Palette, Plug, Plus, Square, X, Zap } from 'lucide-react';
import { readEnabledTools, writeEnabledTools } from '../connectors/catalog';
import { updateSettings, useSettings } from '../settings/settings';
import { useVoiceInput } from './useVoiceInput';
import { ACCEPT, readAttachment } from './files';
import type { Attachment } from './types';

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-surface-2 border border-line'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-fg/90 transition-all ${on ? 'left-[18px] !bg-on-accent' : 'left-0.5'}`} />
    </span>
  );
}

function OptionsMenu() {
  const settings = useSettings();
  const [open, setOpen] = useState(false);
  const [tools, setTools] = useState<string[]>(readEnabledTools);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const flip = (id: string) => {
    const next = tools.includes(id) ? tools.filter((t) => t !== id) : [...tools, id];
    setTools(next);
    writeEnabledTools(next);
  };

  const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-surface-2';

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="Options" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
        <MoreVertical className="h-5 w-5" />
      </button>
      {open && (
        <div className="absolute bottom-full right-0 z-40 mb-2 w-72 origin-bottom-right rounded-2xl border border-line bg-surface p-2 shadow-2xl animate-popIn">
          <button type="button" onClick={() => flip('search')} className={row} role="switch" aria-checked={tools.includes('search')}>
            <Globe className="h-4 w-4 text-accent-ink" />
            <span className="flex-1">Web search</span>
            <Toggle on={tools.includes('search')} />
          </button>
          <button type="button" onClick={() => flip('image')} className={row} role="switch" aria-checked={tools.includes('image')}>
            <ImageIcon className="h-4 w-4 text-accent-ink" />
            <span className="flex-1">Image generation</span>
            <Toggle on={tools.includes('image')} />
          </button>

          <div className="px-3 py-2.5">
            <p className="mb-2 flex items-center gap-2 text-sm"><Zap className="h-4 w-4 text-accent-ink" /> Model</p>
            <div className="flex rounded-full border border-line bg-surface-2 p-1">
              {(['smart', 'fast'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateSettings({ model: m })}
                  aria-pressed={settings.model === m}
                  className={`flex-1 rounded-full py-1.5 text-xs font-semibold capitalize transition ${settings.model === m ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">Smart uses the best model your plan allows.</p>
          </div>

          <div className="mt-1 border-t border-line pt-1">
            <div className={`${row} cursor-default opacity-60 hover:bg-transparent`}>
              <Palette className="h-4 w-4" /> <span className="flex-1">Design systems</span>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">Soon</span>
            </div>
            <div className={`${row} cursor-default opacity-60 hover:bg-transparent`}>
              <Plug className="h-4 w-4" /> <span className="flex-1">Plugins</span>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">Soon</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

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
  const baseRef = useRef('');
  const voice = useVoiceInput(
    (t) => {
      const next = `${baseRef.current}${baseRef.current && t ? ' ' : ''}${t}`;
      setText(next);
      const el = taRef.current;
      if (el) {
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
      }
    },
    (msg) => setError(msg)
  );
  const toggleVoice = () => {
    if (voice.listening) voice.stop();
    else {
      baseRef.current = text.trim();
      setError('');
      voice.start();
    }
  };

  const sentAt = useRef(0);
  const canSend = !busy && (text.trim().length > 0 || files.length > 0);

  const submit = () => {
    if (!canSend) return;
    const now = Date.now();
    if (now - sentAt.current < 800) return; // ignore a duplicate tap or key event
    sentAt.current = now;
    voice.stop();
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
          className="flex items-end gap-1 rounded-[28px] border border-line bg-surface p-2"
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
            placeholder={voice.listening ? 'Listening…' : 'Converse with Green'}
            aria-label="Message"
            className="max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2 py-3 text-base text-fg outline-none placeholder:text-muted"
          />
          {voice.supported && !busy && (
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={voice.listening ? 'Stop dictation' : 'Dictate'}
              aria-pressed={voice.listening}
              className={`grid h-12 w-12 shrink-0 place-items-center rounded-full transition ${voice.listening ? 'bg-danger/15 text-danger animate-micRing' : 'text-muted hover:bg-surface-2 hover:text-fg'}`}
            >
              <Mic className="h-5 w-5" />
            </button>
          )}
          <OptionsMenu />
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
