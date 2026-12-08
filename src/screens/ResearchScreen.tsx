import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Search } from 'lucide-react';
import { Card, OutlineButton, Screen, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';

const TABS = ['Web', 'Scholar', 'My PDFs'] as const;

export function ResearchScreen() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Web');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    const where = tab === 'Scholar' ? 'academic papers (Google Scholar style)' : tab === 'My PDFs' ? 'my uploaded PDFs' : 'the web';
    navigate('/agent', { state: { prefill: `Research "${q}" using ${where}. Give sources with links and APA citations.` } });
  };

  return (
    <Screen>
      <ScreenHeader title="Research" subtitle="Web + Scholar, with real citations" action={<AccountMenu />} />
      <div className="space-y-3 px-4">
        <form onSubmit={submit}>
          <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-4">
            <Search className="h-5 w-5 shrink-0 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask a research question"
              aria-label="Research question"
              className="min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-muted"
            />
          </label>
        </form>

        <div className="flex gap-3">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`h-11 rounded-full border px-5 text-[15px] font-semibold transition ${
                tab === t ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-fg hover:bg-surface-2'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setNote('PDF summaries arrive with the agent update.')}
          className="flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed border-line px-4 py-8 text-center transition hover:bg-surface"
        >
          <FileText className="h-5 w-5 text-accent-ink" />
          <span className="text-lg font-semibold">Summarise a PDF</span>
          <span className="text-[15px] text-muted">Textbook, journal or lecture note</span>
        </button>
        {note && <p className="text-sm text-muted">{note}</p>}

        <p className="pt-2 text-[15px] text-muted">Result card (layout sample)</p>
        <Card className="p-4 opacity-80">
          <p className="text-lg font-semibold">[Paper title]</p>
          <p className="text-[15px] text-muted">[Authors] · [Journal] · [Year]</p>
          <p className="mt-2 text-[17px] leading-snug">[Three-line summary of what the paper found and why it matters to your topic.]</p>
          <div className="mt-4 flex gap-3">
            <OutlineButton disabled className="bg-accent !text-on-accent !border-accent">Cite in APA</OutlineButton>
            <OutlineButton disabled>Open source</OutlineButton>
          </div>
        </Card>
        <p className="text-[15px] text-muted">Every citation links to its source, so you can check am yourself.</p>
      </div>
    </Screen>
  );
}
