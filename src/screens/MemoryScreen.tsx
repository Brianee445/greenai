import { useState } from 'react';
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
  const { memory, save, clear } = useUserMemory();
  const [draft, setDraft] = useState<UserMemory>(memory);
  const [saved, setSaved] = useState(false);

  const onSave = () => {
    save(draft);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const onClear = () => {
    if (!window.confirm('Clear everything Green AI remembers about you on this device?')) return;
    clear();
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
        <PrimaryButton onClick={onSave}>{saved ? 'Saved' : 'Save memory'}</PrimaryButton>
        <OutlineButton className="h-14 w-full" onClick={onClear}>
          Clear all memory
        </OutlineButton>
      </div>
    </Screen>
  );
}
