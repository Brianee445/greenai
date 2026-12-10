import type { ChatMessage } from './types';

export type ArtifactType = 'code' | 'html' | 'markdown' | 'svg';

export interface Artifact {
  key: string; // messageId:artifactId
  id: string;
  type: ArtifactType;
  title: string;
  language: string;
  filename: string;
  content: string;
  complete: boolean;
  version: number;
}

export type Segment = { kind: 'text'; text: string } | { kind: 'artifact'; artifact: Artifact };

const OPEN = /<artifact\b([^>]*)>/i;

function attrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of raw.matchAll(/([a-z-]+)\s*=\s*"([^"]*)"/gi)) out[m[1].toLowerCase()] = m[2];
  return out;
}

const EXT: Record<string, string> = {
  javascript: 'js', typescript: 'ts', python: 'py', html: 'html', css: 'css', json: 'json', java: 'java', c: 'c', cpp: 'cpp',
  csharp: 'cs', go: 'go', rust: 'rs', php: 'php', ruby: 'rb', sql: 'sql', bash: 'sh', shell: 'sh', yaml: 'yml', xml: 'xml',
  markdown: 'md', swift: 'swift', kotlin: 'kt', dart: 'dart', jsx: 'jsx', tsx: 'tsx', svg: 'svg',
};

export function extensionFor(a: Pick<Artifact, 'type' | 'language'>): string {
  if (a.type === 'html') return 'html';
  if (a.type === 'markdown') return 'md';
  if (a.type === 'svg') return 'svg';
  return EXT[a.language.toLowerCase()] ?? 'txt';
}

// Emojis are not allowed in work product; icons must come from real icon packs.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}\u{FE0F}\u{200D}]/gu;

function clean(content: string, type: ArtifactType): string {
  if (type !== 'markdown') content = content.replace(EMOJI, '');
  // Models sometimes wrap the file in a code fence anyway.
  const lines = content.replace(/^\n+/, '').split('\n');
  if (/^```/.test(lines[0] ?? '')) lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  if (/^```\s*$/.test(lines[lines.length - 1] ?? '')) lines.pop();
  return lines.join('\n');
}

/** Split a message into prose and artifacts. Works on partial text while it streams. */
export function splitMessage(messageId: string, text: string): Segment[] {
  const segments: Segment[] = [];
  let rest = text;
  let n = 0;
  for (;;) {
    const m = OPEN.exec(rest);
    if (!m) break;
    if (m.index > 0) segments.push({ kind: 'text', text: rest.slice(0, m.index) });
    const after = rest.slice(m.index + m[0].length);
    const end = after.search(/<\/artifact>/i);
    const complete = end !== -1;
    const body = complete ? after.slice(0, end) : after;
    const a = attrs(m[1]);
    const rawType = (a.type ?? 'code').toLowerCase();
    const type: ArtifactType = rawType === 'html' || rawType === 'markdown' || rawType === 'svg' ? rawType : 'code';
    const art: Artifact = {
      key: `${messageId}:${a.id || `a${n}`}`,
      id: a.id || `a${n}`,
      type,
      title: a.title || a.filename || 'Untitled',
      language: (a.language || (type === 'html' ? 'html' : type === 'svg' ? 'svg' : type === 'markdown' ? 'markdown' : 'text')).toLowerCase(),
      filename: '',
      content: clean(body, type),
      complete,
      version: 1,
    };
    art.filename = a.filename || `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'file'}.${extensionFor(art)}`;
    segments.push({ kind: 'artifact', artifact: art });
    n++;
    if (!complete) return segments; // still streaming
    rest = after.slice(end + '</artifact>'.length);
  }
  // Hide a half-typed "<artif" at the very end so it never flashes in the chat.
  rest = rest.replace(/<(a(r(t(i(f(a(c(t)?)?)?)?)?)?)?)?$/i, '');
  if (rest) segments.push({ kind: 'text', text: rest });
  return segments;
}

/** Parse every message once and number versions of artifacts that share an id. */
export function parseThread(messages: ChatMessage[]): Map<string, Segment[]> {
  const out = new Map<string, Segment[]>();
  const seen = new Map<string, number>();
  for (const m of messages) {
    if (m.role !== 'agent') continue;
    const segs = splitMessage(m.id, m.text);
    for (const s of segs) {
      if (s.kind !== 'artifact') continue;
      const v = (seen.get(s.artifact.id) ?? 0) + 1;
      seen.set(s.artifact.id, v);
      s.artifact.version = v;
    }
    out.set(m.id, segs);
  }
  return out;
}

/** Plain text of a message without artifact bodies (for copy). */
export function proseOf(segments: Segment[]): string {
  return segments.filter((s): s is { kind: 'text'; text: string } => s.kind === 'text').map((s) => s.text).join('').trim();
}
