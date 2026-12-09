import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Screen, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { useUserMemory, type UserMemory } from '../memory/useUserMemory';
import { updateSettings, useSettings } from '../settings/settings';

type FieldKey = 'projectTopic' | 'department' | 'supervisorStyle' | 'writingStyle';
const FIELDS: { key: FieldKey; label: string; placeholder: string }[] = [
  { key: 'projectTopic', label: 'Current focus', placeholder: 'A project or topic you are working on' },
  { key: 'department', label: 'Field or department', placeholder: 'What you study or do' },
  { key: 'supervisorStyle', label: 'Who you report to', placeholder: 'e.g. supervisor is strict on APA' },
  { key: 'writingStyle', label: 'Writing style', placeholder: 'e.g. simple and direct' },
];

export function MemoryScreen() {
  const { memory, loaded, save, clear } = useUserMemory();
  const settings = useSettings();
  const [draft, setDraft] = useState<UserMemory>(memory);
  const [newNote, setNewNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');
  const timer = useRef<number>();

  useEffect(() => {
    if (loaded) setDraft(memory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const commit = async (next: UserMemory) => {
    setDraft(next);
    const ok = await save(next);
    setStatus(ok ? 'saved' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 1800);
  };

  const addNote = () => {
    const t = newNote.trim().slice(0, 300);
    if (!t) return;
    setNewNote('');
    void commit({ ...draft, notes: [...draft.notes, t].slice(-50) });
  };

  const reset = async () => {
    if (!window.confirm('Reset everything Green remembers about you? This cannot be undone.')) return;
    await clear();
    setDraft({ projectTopic: '', department: '', supervisorStyle: '', writingStyle: '', notes: [] });
  };

  const heading = 'px-1 pb-2 pt-4 text-xs font-medium uppercase tracking-wide text-muted';

  return (
    <Screen>
      <ScreenHeader title="Memory" subtitle="What Green remembers about you" action={<AccountMenu />} />
      <div className="px-4">
        <button
          type="button"
          role="switch"
          aria-checked={settings.memory}
          onClick={() => updateSettings({ memory: !settings.memory })}
          className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Use memory</span>
            <span className="block text-sm text-muted">Green reads or saves memory only when you ask, for example &ldquo;remember that I prefer short answers&rdquo;.</span>
          </span>
          <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${settings.memory ? 'bg-accent' : 'border border-line bg-surface-2'}`}>
            <span className={`absolute top-0.5 h-6 w-6 rounded-full transition-all ${settings.memory ? 'left-[22px] bg-on-accent' : 'left-0.5 bg-fg/80'}`} />
          </span>
        </button>

        <p className={heading}>Remembered {status !== 'idle' && <span className={status === 'saved' ? 'text-accent-ink' : 'text-danger'}>· {status === 'saved' ? 'Saved' : 'Could not save'}</span>}</p>
        <div className="space-y-2">
          {draft.notes.length === 0 && <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">Nothing yet. Ask Green to remember something, or add it below.</p>}
          {draft.notes.map((n, i) => (
            <div key={`${i}-${n}`} className="flex items-start gap-3 rounded-2xl border border-line bg-surface py-3 pl-4 pr-2 animate-fadeIn">
              <p className="min-w-0 flex-1 break-words text-[15px]">{n}</p>
              <button type="button" aria-label="Forget this" onClick={() => void commit({ ...draft, notes: draft.notes.filter((_, j) => j !== i) })} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <form onSubmit={(e) => { e.preventDefault(); addNote(); }} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2 pl-4">
            <input value={newNote} onChange={(e) => setNewNote(e.target.value)} maxLength={300} placeholder="Add something to remember" aria-label="Add a memory" className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-fg outline-none placeholder:text-muted" />
            <button type="submit" disabled={!newNote.trim()} aria-label="Add" className="grid h-10 w-10 place-items-center rounded-full bg-accent text-on-accent disabled:opacity-50">
              <Plus className="h-5 w-5" />
            </button>
          </form>
        </div>

        <p className={heading}>About you</p>
        <div className="space-y-2">
          {FIELDS.map((f) => (
            <label key={f.key} className="block rounded-2xl border border-line bg-surface px-4 py-3">
              <span className="text-sm text-muted">{f.label}</span>
              <input
                value={draft[f.key]}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                onBlur={() => draft[f.key] !== memory[f.key] && void commit(draft)}
                placeholder={f.placeholder}
                maxLength={300}
                className="mt-1 block w-full bg-transparent text-base text-fg outline-none placeholder:text-muted"
              />
            </label>
          ))}
        </div>

        <button type="button" onClick={() => void reset()} className="mt-6 h-12 w-full rounded-full border border-danger/40 font-semibold text-danger transition hover:bg-danger/10">
          Reset memory
        </button>
      </div>
    </Screen>
  );
}
