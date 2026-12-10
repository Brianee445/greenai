import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, FileCode2, FileText, Globe, Image as ImageIcon, MessageSquare } from 'lucide-react';
import { Screen, ScreenHeader, PrimaryButton } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { useAuth } from '../auth/hooks/useAuth';
import { useAuthModal } from '../auth/providers/AuthModalProvider';
import { listArtifactMessages, listThreads } from '../chat/threadStore';
import { splitMessage, type Artifact, type ArtifactType } from '../chat/artifacts';
import { ArtifactPanel } from '../chat/ArtifactPanel';
import { buildZip } from '../chat/zipWrite';
import { save } from '../chat/download';

interface Item { artifact: Artifact; conversationId: string; chat: string; createdAt: number }

const ICON = { code: FileCode2, html: Globe, markdown: FileText, svg: ImageIcon } as const;
const FILTERS: { id: 'all' | ArtifactType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'code', label: 'Code' },
  { id: 'markdown', label: 'Documents' },
  { id: 'html', label: 'Web pages' },
  { id: 'svg', label: 'Graphics' },
];

export function ArtifactsScreen() {
  const { user, isAuthenticated } = useAuth();
  const { showAuthModal } = useAuthModal();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | ArtifactType>('all');
  const [open, setOpen] = useState<Item | null>(null);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    let cancelled = false;
    Promise.all([listArtifactMessages(user.id), listThreads(user.id)])
      .then(([msgs, threads]) => {
        if (cancelled) return;
        const titles = new Map(threads.map((t) => [t.id, t.title]));
        const latest = new Map<string, Item>(); // newest version of each artifact, per chat
        const versions = new Map<string, number>();
        for (const m of msgs) {
          for (const seg of splitMessage(m.id, m.content)) {
            if (seg.kind !== 'artifact' || !seg.artifact.complete) continue;
            const k = `${m.conversationId}:${seg.artifact.id}`;
            const v = (versions.get(k) ?? 0) + 1;
            versions.set(k, v);
            latest.set(k, { artifact: { ...seg.artifact, version: v }, conversationId: m.conversationId, chat: titles.get(m.conversationId) ?? 'Chat', createdAt: m.createdAt });
          }
        }
        setItems([...latest.values()].sort((a, b) => b.createdAt - a.createdAt));
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) {
          setError('Could not load your artifacts.');
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const shown = useMemo(() => (items ?? []).filter((i) => filter === 'all' || i.artifact.type === filter), [items, filter]);

  const downloadAll = () => {
    const used = new Set<string>();
    const files = shown.map((i) => {
      const folder = i.chat.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'chat';
      let path = `${folder}/${i.artifact.filename}`;
      for (let n = 2; used.has(path); n++) path = `${folder}/${n}-${i.artifact.filename}`;
      used.add(path);
      return { path, content: i.artifact.content };
    });
    save(buildZip(files), 'green-ai-artifacts.zip');
  };

  return (
    <Screen>
      <ScreenHeader title="Artifacts" subtitle="Everything Green has written for you" action={<AccountMenu />} />
      <div className="space-y-3 px-4">
        {!isAuthenticated ? (
          <PrimaryButton onClick={() => showAuthModal({ title: 'Sign in to see your artifacts', description: 'Code and documents are saved to your account.' })}>Sign in</PrimaryButton>
        ) : (
          <>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${filter === f.id ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface hover:bg-surface-2'}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            {items === null && <p className="text-sm text-muted">Loading…</p>}
            {items && shown.length === 0 && !error && <p className="py-8 text-center text-sm text-muted">Nothing here yet. Ask Green to write some code or a document.</p>}
            {shown.length > 1 && (
              <button type="button" onClick={downloadAll} className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-accent/50 font-semibold text-accent-ink transition hover:bg-accent/10">
                <Archive className="h-4 w-4" /> Download {shown.length} files (.zip)
              </button>
            )}
            <ul className="space-y-2">
              {shown.map((i) => {
                const Icon = ICON[i.artifact.type];
                return (
                  <li key={`${i.conversationId}:${i.artifact.id}`}>
                    <button type="button" onClick={() => setOpen(i)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition hover:bg-surface-2">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-ink">
                        <Icon className="h-6 w-6" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{i.artifact.title}</span>
                        <span className="block truncate text-sm text-muted">
                          {i.artifact.filename}{i.artifact.version > 1 ? ` · v${i.artifact.version}` : ''} · {new Date(i.createdAt).toLocaleDateString()}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] bg-bg">
          <ArtifactPanel
            artifact={open.artifact}
            onClose={() => setOpen(null)}
            extra={
              <Link to={`/agent/${open.conversationId}`} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-sm hover:bg-surface-2">
                <MessageSquare className="h-4 w-4" /> Chat
              </Link>
            }
          />
        </div>
      )}
    </Screen>
  );
}
