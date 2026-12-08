export interface ConnectorDef {
  id: string;
  name: string;
  description: string;
  letter: string;
  /** builtin: works today without sign-in to a third party; oauth: needs the connectors backend */
  kind: 'builtin' | 'oauth';
}

export const CONNECTORS: ConnectorDef[] = [
  { id: 'google-drive', name: 'Google Drive and Docs', description: 'Read and continue project', letter: 'G', kind: 'oauth' },
  { id: 'pdf', name: 'PDF Reader', description: 'Read uploaded files', letter: 'P', kind: 'builtin' },
  { id: 'search', name: 'Web and Scholar search', description: 'Papers and current info', letter: 'W', kind: 'builtin' },
  { id: 'whatsapp', name: 'WhatsApp', description: 'Send summaries, chat', letter: 'W', kind: 'oauth' },
  { id: 'calendar', name: 'Calendar', description: 'Meeting and defense reminders', letter: 'C', kind: 'oauth' },
  { id: 'notion', name: 'Notion', description: 'Organise project notes', letter: 'N', kind: 'oauth' },
  { id: 'zotero', name: 'Zotero / Mendeley', description: 'APA references', letter: 'Z', kind: 'oauth' },
  { id: 'music', name: 'Spotify / YouTube Music', description: 'Calm music', letter: 'S', kind: 'oauth' },
  { id: 'mood', name: 'Mood Tracker', description: 'Stress patterns', letter: 'M', kind: 'oauth' },
  { id: 'gmail', name: 'Gmail', description: 'Summarise and draft replies', letter: 'G', kind: 'oauth' },
  { id: 'image', name: 'Image Generation', description: 'Diagrams and visuals', letter: 'I', kind: 'builtin' },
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
