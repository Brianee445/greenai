import { useEffect, useState } from 'react';
import { PrimaryButton, OutlineButton, Screen, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { useUserMemory, type UserMemory } from '../memory/useUserMemory';
import { clearConversationMemory } from '../utils/memoryUtils';

const FIELDS: { key: keyof UserMemory; label: string; placeholder: string }[] = [
  { key: 'projectTopic', label: 'Project topic', placeholder: 'Add your topic' },
  { key: 'department', label: 'Department', placeholder: 'Add your department' },
  { key: 'supervisorStyle', label: 'Supervisor style', placeholder: 'e.g. strict on APA, short sentences' },
  { key: 'writingStyle', label: 'Writing style', placeholder: 'e.g. simple and direct' },
];

export function MemoryScreen() {
  const { memory, loaded, save, clear } = useUserMemory();
  const [draft, setDraft] = useState<UserMemory>(memory);
  const [saved, setSaved] = useState<'idle' | 'ok' | 'failed'>('idle');

  // Fill the form once the saved copy has loaded
  useEffect(() => {
    if (loaded) setDraft(memory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const onSave = async () => {
    const ok = await save(draft);
    setSaved(ok ? 'ok' : 'failed');
    window.setTimeout(() => setSaved('idle'), 2200);
  };

  const onClear = async () => {
    if (!window.confirm('Clear everything Green AI remembers about you?')) return;
    await clear();
    clearConversationMemory();
    setDraft({ projectTopic: '', department: '', supervisorStyle: '', writingStyle: '' });
  };

  return (
    <Screen>
      <ScreenHeader title="Memory" subtitle="What Green AI remembers about you" action={<AccountMenu />} />
      <div className="space-y-3 px-4">
        {FIELDS.map((f) => (
          <label key={f.key} className="block rounded-2xl border border-line bg-surface px-4 py-3">
            <span className="text-[15px] text-muted">{f.label}</span>
            <input
              value={draft[f.key]}
              onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              placeholder={f.placeholder}
              className="mt-1 block w-full bg-transparent text-lg text-fg outline-none placeholder:text-muted"
            />
          </label>
        ))}
        <PrimaryButton onClick={onSave}>{saved === 'ok' ? 'Saved' : saved === 'failed' ? 'Could not save. Try again' : 'Save memory'}</PrimaryButton>
        <OutlineButton className="h-14 w-full" onClick={onClear}>
          Clear all memory
        </OutlineButton>
      </div>
    </Screen>
  );
}
