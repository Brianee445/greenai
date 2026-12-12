// Document model shared by the preview, the print/PDF page and the .docx writer.
export type Align = 'left' | 'center' | 'right' | 'justify';

export interface Run {
  t: string;
  b?: boolean;
  i?: boolean;
  s?: boolean;
  code?: boolean;
  href?: string;
}

export type Block =
  | { k: 'h'; level: number; runs: Run[]; align?: Align }
  | { k: 'p'; lines: Run[][]; align?: Align }
  | { k: 'li'; ordered: boolean; level: number; list: number; runs: Run[]; check: boolean | null; align?: Align }
  | { k: 'quote'; lines: Run[][]; align?: Align }
  | { k: 'code'; text: string }
  | { k: 'table'; head: Run[][]; rows: Run[][][]; aligns: Align[] }
  | { k: 'hr' }
  | { k: 'pb' };

export interface Meta {
  type: 'letter' | 'report' | 'memo' | 'resume' | 'doc';
  org: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  accent: string;
  font: 'serif' | 'sans';
  letterhead: 'left' | 'center' | 'band';
  footer: string;
  hasLetterhead: boolean;
}

export interface Doc {
  meta: Meta;
  blocks: Block[];
  title: string;
}

const DEFAULT_ACCENT = '#15803d';

// ── Inline formatting ──────────────────────────────────────────────────────
const INLINE =
  /(`[^`\n]+`)|(\*\*(?:[^*]|\*(?!\*))+?\*\*)|(__(?:[^_]|_(?!_))+?__)|(~~[^~\n]+?~~)|(\*[^*\s](?:[^*\n]*[^*\s])?\*)|((?<![\w])_[^_\s](?:[^_\n]*[^_\s])?_(?![\w]))|(\[[^\]\n]+\]\([^)\s]+\))/;

export function inline(src: string, base: Omit<Run, 't'> = {}): Run[] {
  const out: Run[] = [];
  let rest = src;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push({ ...base, t: rest });
      break;
    }
    if (m.index > 0) out.push({ ...base, t: rest.slice(0, m.index) });
    const tok = m[0];
    if (m[1]) out.push({ ...base, t: tok.slice(1, -1), code: true });
    else if (m[2] || m[3]) out.push(...inline(tok.slice(2, -2), { ...base, b: true }));
    else if (m[4]) out.push(...inline(tok.slice(2, -2), { ...base, s: true }));
    else if (m[5] || m[6]) out.push(...inline(tok.slice(1, -1), { ...base, i: true }));
    else if (m[7]) {
      const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!;
      const href = /^(https?:|mailto:|tel:|#)/i.test(lm[2]) ? lm[2] : undefined;
      out.push(...inline(lm[1], href ? { ...base, href } : base));
    }
    rest = rest.slice(m.index + tok.length);
  }
  return out.filter((r) => r.t !== '');
}

// ── Front matter ───────────────────────────────────────────────────────────
function frontMatter(md: string): { data: Record<string, string>; body: string } {
  const m = /^\s*---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(md);
  if (!m) return { data: {}, body: md };
  const data: Record<string, string> = {};
  for (const line of m[1].split('\n')) {
    const kv = /^\s*([A-Za-z_ -]+?)\s*:\s*(.*?)\s*$/.exec(line);
    if (kv) data[kv[1].toLowerCase().replace(/[ -]/g, '_')] = kv[2].replace(/^["']|["']$/g, '');
  }
  return { data, body: md.slice(m[0].length) };
}

const ALIGNS = ['left', 'center', 'right', 'justify'];

export function parseDoc(md: string, fallbackTitle = ''): Doc {
  const { data, body } = frontMatter(md.replace(/\r\n/g, '\n'));
  const accent = /^#[0-9a-f]{6}$/i.test(data.accent ?? data.color ?? '') ? (data.accent ?? data.color) : DEFAULT_ACCENT;
  const type = (['letter', 'report', 'memo', 'resume'] as const).find((t) => t === (data.type ?? '').toLowerCase()) ?? 'doc';
  const org = data.org ?? data.company ?? data.organization ?? data.organisation ?? '';
  const meta: Meta = {
    type,
    org,
    tagline: data.tagline ?? '',
    address: data.address ?? '',
    phone: data.phone ?? data.tel ?? '',
    email: data.email ?? '',
    website: data.website ?? data.web ?? '',
    accent,
    font: data.font === 'sans' || data.font === 'serif' ? data.font : type === 'letter' || type === 'memo' ? 'serif' : 'sans',
    letterhead: data.letterhead === 'center' || data.letterhead === 'band' ? data.letterhead : 'left',
    footer: data.footer ?? '',
    hasLetterhead: false,
  };
  meta.hasLetterhead = !!(meta.org || meta.address || meta.phone || meta.email || meta.website);

  const lines = body.split('\n');
  const blocks: Block[] = [];
  let align: Align | undefined;
  let title = '';
  let listId = 0;
  let indents: number[] = [];

  const isStart = (l: string) =>
    /^\s*(#{1,6}\s|```|>|:::|([-*_])(\s*\2){2,}\s*$|\\newpage|\\pagebreak|\[pagebreak\]|<!--\s*pagebreak)/i.test(l) ||
    /^\s*([-*+]|\d+[.)])\s+/.test(l);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      indents = indents.length && blocks[blocks.length - 1]?.k === 'li' ? indents : [];
      continue;
    }
    if (trimmed.startsWith('```')) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) buf.push(lines[i++]);
      blocks.push({ k: 'code', text: buf.join('\n') });
      continue;
    }
    const cont = /^:::\s*(\w*)\s*$/.exec(trimmed);
    if (cont) {
      const a = cont[1].toLowerCase();
      align = ALIGNS.includes(a) ? (a as Align) : undefined;
      continue;
    }
    if (/^(\\newpage|\\pagebreak|\[pagebreak\]|<!--\s*pagebreak\s*-->)$/i.test(trimmed)) {
      blocks.push({ k: 'pb' });
      continue;
    }
    if (/^([-*_])(\s*\1){2,}$/.test(trimmed)) {
      blocks.push({ k: 'hr' });
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(trimmed);
    if (h) {
      const runs = inline(h[2]);
      if (!title && h[1].length === 1) title = runs.map((r) => r.t).join('');
      blocks.push({ k: 'h', level: h[1].length, runs, align });
      continue;
    }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const indent = li[1].replace(/\t/g, '    ').length;
      while (indents.length && indents[indents.length - 1] > indent) indents.pop();
      if (!indents.length || indents[indents.length - 1] < indent) indents.push(indent);
      const level = Math.min(indents.length - 1, 3);
      const ordered = /\d/.test(li[2]);
      const prev = blocks[blocks.length - 1];
      if (level === 0 && (prev?.k !== 'li' || (prev.level === 0 && prev.ordered !== ordered))) listId++;
      const task = /^\[( |x|X)\]\s+(.*)$/.exec(li[3]);
      blocks.push({ k: 'li', ordered, level, list: listId, runs: inline(task ? task[2] : li[3]), check: task ? task[1] !== ' ' : null, align });
      continue;
    }
    indents = [];
    if (trimmed.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      i--;
      blocks.push({ k: 'quote', lines: q.filter((x) => x.trim()).map((x) => inline(x.trim())), align });
      continue;
    }
    if (trimmed.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const cells = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const head = cells(trimmed).map((c) => inline(c));
      const aligns = cells(lines[i + 1]).map<Align>((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : 'left'));
      i += 2;
      const rows: Run[][][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(cells(lines[i++]).map((c) => inline(c)));
      i--;
      blocks.push({ k: 'table', head, rows, aligns });
      continue;
    }
    // Paragraph: consecutive lines keep their line breaks (letters and address blocks need them).
    const para: string[] = [trimmed.replace(/\\$/, '')];
    while (i + 1 < lines.length && lines[i + 1].trim() && !isStart(lines[i + 1])) para.push(lines[++i].trim().replace(/\\$/, ''));
    blocks.push({ k: 'p', lines: para.map((p) => inline(p)), align });
  }
  return { meta, blocks, title: title || fallbackTitle };
}
