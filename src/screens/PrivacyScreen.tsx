import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { Screen, ScreenHeader, useGoBack } from '../shell/ui';
import { useAuth } from '../auth/hooks/useAuth';
import { useUserMemory } from '../memory/useUserMemory';
import { supabase } from '../lib/supabase';

const db = supabase as never as { from: (t: string) => ReturnType<typeof supabase.from> };

const FACTS = [
  ['What we store', 'Your chats (messages, attachments names, drafts and sources), your Memory, and your account details. Uploaded file contents are sent to the AI to answer you and are not kept as files.'],
  ['Who processes it', 'Your messages are sent to Google Gemini to generate replies. Your data is stored with our database provider, Supabase.'],
  ['Memory', 'Green reads or saves memory only when you ask. You can turn it off or reset it any time on the Memory page.'],
  ['Sending', 'Green never sends an email or message for you. It only prepares drafts you copy yourself.'],
  ['Your control', 'Export everything below, delete all chats, or reset memory. Deleting is permanent.'],
];

export function PrivacyScreen() {
  const back = useGoBack('/settings');
  const { user } = useAuth();
  const { memory, clear } = useUserMemory();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const exportData = async () => {
    if (!user) return;
    setBusy(true);
    setNote('');
    try {
      const [c, m] = await Promise.all([
        db.from('conversations').select('*').eq('user_id', user.id),
        db.from('messages').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
      ]);
      if (c.error || m.error) throw new Error('export failed');
      const blob = new Blob([JSON.stringify({ email: user.email, exportedAt: new Date().toISOString(), memory, conversations: c.data, messages: m.data }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'green-ai-data.json';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      setNote('Could not export your data. Try again.');
    }
    setBusy(false);
  };

  const deleteChats = async () => {
    if (!user || !window.confirm('Delete all your chats? This cannot be undone.')) return;
    setBusy(true);
    const { error } = await db.from('conversations').delete().eq('user_id', user.id);
    setNote(error ? 'Could not delete your chats. Try again.' : 'All chats deleted.');
    setBusy(false);
  };

  const resetMemory = async () => {
    if (!window.confirm('Reset everything Green remembers about you?')) return;
    setBusy(true);
    const ok = await clear();
    setNote(ok ? 'Memory reset.' : 'Could not reset memory. Try again.');
    setBusy(false);
  };

  const btn = 'flex h-12 w-full items-center justify-center gap-2 rounded-full border font-semibold transition disabled:opacity-50';

  return (
    <Screen>
      <ScreenHeader title="Privacy and data" onBack={back} />
      <div className="space-y-5 px-4">
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
          {FACTS.map(([t, d]) => (
            <div key={t}>
              <p className="font-semibold">{t}</p>
              <p className="text-[15px] text-muted">{d}</p>
            </div>
          ))}
        </div>

        {user ? (
          <div className="space-y-3">
            <button type="button" disabled={busy} onClick={() => void exportData()} className={`${btn} border-accent/60 text-accent-ink hover:bg-accent/10`}>
              <Download className="h-4 w-4" /> Export my data
            </button>
            <button type="button" disabled={busy} onClick={() => void resetMemory()} className={`${btn} border-line hover:bg-surface-2`}>
              Reset memory
            </button>
            <button type="button" disabled={busy} onClick={() => void deleteChats()} className={`${btn} border-danger/40 text-danger hover:bg-danger/10`}>
              <Trash2 className="h-4 w-4" /> Delete all chats
            </button>
            {note && <p role="status" className="text-center text-sm text-muted">{note}</p>}
          </div>
        ) : (
          <p className="text-center text-sm text-muted">Sign in to export or delete your data.</p>
        )}
      </div>
    </Screen>
  );
}
