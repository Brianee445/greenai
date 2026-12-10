import { useNavigate } from 'react-router-dom';
import { BookOpen, Code2, FileText, Heart, Image as ImageIcon, Lightbulb, Mail, PenLine, Search, Sparkles, type LucideIcon } from 'lucide-react';
import { Screen, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';

interface Capability {
  label: string;
  hint: string;
  Icon: LucideIcon;
  tone: string;
  /** a route to open, or a starter message for the agent */
  to?: string;
  prompt?: string;
  mode?: 'companion' | 'humanize';
}

const CAPABILITIES: Capability[] = [
  { label: 'Companion', hint: 'Talk it through, no judgement', Icon: Heart, tone: 'bg-rose-500/15 text-rose-500', mode: 'companion' },
  { label: 'Research', hint: 'Sources you can check', Icon: Search, tone: 'bg-sky-500/15 text-sky-500', prompt: 'Research this for me and give sources with links: ' },
  { label: 'Write', hint: 'Essays, posts, anything', Icon: PenLine, tone: 'bg-amber-500/15 text-amber-500', prompt: 'Help me write ' },
  { label: 'Learn', hint: 'Explain it simply', Icon: Lightbulb, tone: 'bg-yellow-500/15 text-yellow-500', prompt: 'Explain this to me simply, with an example: ' },
  { label: 'Code', hint: 'Build, fix, understand', Icon: Code2, tone: 'bg-violet-500/15 text-violet-500', prompt: 'Help me with some code: ' },
  { label: 'Draft a message', hint: 'Email or Telegram', Icon: Mail, tone: 'bg-red-500/15 text-red-400', prompt: 'Draft a message for me. Who is it to, and what should it say? ' },
  { label: 'Summarise a file', hint: 'PDF, notes or text', Icon: FileText, tone: 'bg-emerald-500/15 text-emerald-500', prompt: 'Summarise the attached file in a few clear points.' },
  { label: 'Create an image', hint: 'Diagrams and visuals', Icon: ImageIcon, tone: 'bg-fuchsia-500/15 text-fuchsia-500', prompt: 'Create an image of ' },
  { label: 'Humanize', hint: 'Rewrite in your voice', Icon: Sparkles, tone: 'bg-accent/15 text-accent-ink', mode: 'humanize', prompt: '' },
  { label: 'Project', hint: 'Plan long work in stages', Icon: BookOpen, tone: 'bg-blue-500/15 text-blue-500', to: '/agent/project' },
];

export function ExploreScreen() {
  const navigate = useNavigate();
  const open = (c: Capability) => (c.to ? navigate(c.to) : navigate('/agent', { state: { prefill: c.prompt, mode: c.mode } }));

  return (
    <Screen>
      <ScreenHeader title="Explore" subtitle="Everything Green can do" action={<AccountMenu />} />
      <div className="grid grid-cols-2 gap-3 px-4">
        {CAPABILITIES.map((c, i) => (
          <button
            key={c.label}
            type="button"
            onClick={() => open(c)}
            style={{ animationDelay: `${i * 40}ms` }}
            className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:bg-surface-2 animate-fadeIn [animation-fill-mode:backwards]"
          >
            <span className={`grid h-11 w-11 place-items-center rounded-xl ${c.tone}`}>
              <c.Icon className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-semibold">{c.label}</span>
              <span className="block text-sm text-muted">{c.hint}</span>
            </span>
          </button>
        ))}
      </div>
    </Screen>
  );
}
