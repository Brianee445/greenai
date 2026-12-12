import {
  CalendarDays, FileText, FolderOpen, Globe, Image as ImageIcon, Mail, Music, Send, Smile, StickyNote, BookOpen,
  type LucideIcon,
} from 'lucide-react';

export interface ConnectorDef {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  /** Tailwind classes for the icon tile */
  tone: string;
  /** Optional official logo (path or URL); replaces the icon when set */
  logo?: string;
  /** builtin: toggle; account: connected through the connectors service (token or key); oauth: not available yet */
  kind: 'builtin' | 'account' | 'oauth';
}

export const CONNECTORS: ConnectorDef[] = [
  { id: 'google-drive', name: 'Google Drive and Docs', description: 'Read and continue project', icon: FolderOpen, tone: 'bg-amber-500/15 text-amber-500', kind: 'oauth' },
  { id: 'pdf', name: 'PDF Reader', description: 'Read uploaded files', icon: FileText, tone: 'bg-rose-500/15 text-rose-500', kind: 'builtin' },
  { id: 'search', name: 'Web and Scholar search', description: 'Papers and current info', icon: Globe, tone: 'bg-sky-500/15 text-sky-500', kind: 'builtin' },
  { id: 'telegram', name: 'Telegram', description: 'Send replies to your own Telegram', icon: Send, tone: 'bg-blue-500/15 text-blue-500', kind: 'account' },
  { id: 'calendar', name: 'Calendar', description: 'Meeting and defense reminders', icon: CalendarDays, tone: 'bg-blue-500/15 text-blue-400', kind: 'oauth' },
  { id: 'notion', name: 'Notion', description: 'Organise project notes', icon: StickyNote, tone: 'bg-zinc-500/20 text-fg', kind: 'oauth' },
  { id: 'zotero', name: 'Zotero', description: 'Search your library, APA references', icon: BookOpen, tone: 'bg-red-500/15 text-red-500', kind: 'account' },
  { id: 'music', name: 'Spotify / YouTube Music', description: 'Calm music', icon: Music, tone: 'bg-emerald-500/15 text-emerald-500', kind: 'oauth' },
  { id: 'mood', name: 'Mood Tracker', description: 'Log and review how you feel', icon: Smile, tone: 'bg-violet-500/15 text-violet-500', kind: 'account' },
  { id: 'gmail', name: 'Gmail', description: 'Summarise and draft replies', icon: Mail, tone: 'bg-red-500/15 text-red-400', kind: 'oauth' },
  { id: 'image', name: 'Image Generation', description: 'Diagrams and visuals', icon: ImageIcon, tone: 'bg-fuchsia-500/15 text-fuchsia-500', kind: 'builtin' },
];

const KEY = 'greenai-enabled-tools';

const DEFAULT_ENABLED = ['pdf', 'search', 'image'];

export function readEnabledTools(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    /* ignore */
  }
  return [...DEFAULT_ENABLED];
}

export function writeEnabledTools(ids: string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}
