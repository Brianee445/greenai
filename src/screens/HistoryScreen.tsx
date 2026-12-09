import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Trash2 } from 'lucide-react';
import { Screen, ScreenHeader, PrimaryButton } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { useAuth } from '../auth/hooks/useAuth';
import { useAuthModal } from '../auth/providers/AuthModalProvider';
import { deleteThread, listThreads } from '../chat/threadStore';
import type { ThreadSummary } from '../chat/types';

export function HistoryScreen() {
  const { user, isAuthenticated } = useAuth();
  const { showAuthModal } = useAuthModal();
  const [threads, setThreads] = useState<ThreadSummary[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setThreads([]);
      return;
    }
    let cancelled = false;
    listThreads(user.id)
      .then((t) => !cancelled && setThreads(t))
      .catch((e) => {
        console.error(e);
        if (!cancelled) {
          setError('Could not load your chats.');
          setThreads([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const remove = async (id: string) => {
    if (!window.confirm('Delete this chat?')) return;
    try {
      await deleteThread(id);
      setThreads((prev) => (prev ?? []).filter((t) => t.id !== id));
    } catch {
      setError('Could not delete that chat.');
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Chats" subtitle="Pick up where you left off" action={<AccountMenu />} />
      <div className="space-y-3 px-4">
        {!isAuthenticated ? (
          <PrimaryButton onClick={() => showAuthModal({ title: 'Sign in to see your chats', description: 'Chats are saved to your account.' })}>
            Sign in
          </PrimaryButton>
        ) : (
          <>
            <Link to="/agent" className="flex h-14 w-full items-center justify-center rounded-full bg-accent font-semibold text-on-accent transition hover:bg-accent-hover">
              New chat
            </Link>
            {error && <p className="text-sm text-danger">{error}</p>}
            {threads === null && <p className="text-sm text-muted">Loading…</p>}
            {threads?.length === 0 && !error && <p className="py-6 text-center text-sm text-muted">No chats yet.</p>}
            <ul className="space-y-2">
              {(threads ?? []).map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 pl-4">
                  <MessageSquare className="h-5 w-5 shrink-0 text-accent-ink" />
                  <Link to={`/agent/${t.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-medium">{t.title}</p>
                    <p className="text-xs text-muted">{new Date(t.updatedAt).toLocaleString()}</p>
                  </Link>
                  <button type="button" aria-label="Delete chat" onClick={() => void remove(t.id)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-danger">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Screen>
  );
}
