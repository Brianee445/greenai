import { Fragment, type MouseEvent, type ReactNode } from 'react';

const SAFE_URL = /^https?:\/\//i;

export const slugify = (t: string) =>
  t.toLowerCase().replace(/<[^>]+>/g, '').replace(/[`*_~[\]()]/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

function inline(text: string, keyBase: string, doc: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*[^*\s][^*\n]*\*|_[^_\s][^_\n]*_)|(\[[^\]\n]+\]\([^)\s]+\))/g;
  let last = 0;
  let i = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyBase}-${i++}`;
    if (tok.startsWith('`')) {
      out.push(<code key={key} className={`rounded px-1.5 py-0.5 text-[0.88em] ${doc ? 'bg-neutral-100 text-emerald-800' : 'bg-surface-2'}`}>{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith('**')) {
      out.push(<strong key={key}>{inline(tok.slice(2, -2), key, doc)}</strong>);
    } else if (tok.startsWith('~~')) {
      out.push(<del key={key}>{tok.slice(2, -2)}</del>);
    } else if (tok.startsWith('*') || tok.startsWith('_')) {
      out.push(<em key={key}>{tok.slice(1, -1)}</em>);
    } else {
      const lm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      if (lm && (SAFE_URL.test(lm[2]) || lm[2].startsWith('#'))) {
        const anchor = lm[2].startsWith('#');
        out.push(
          <a
            key={key}
            href={lm[2]}
            {...(anchor ? { onClick: (e: MouseEvent<HTMLAnchorElement>) => jump(e, lm[2].slice(1)) } : { target: '_blank', rel: 'noopener noreferrer' })}
            className={doc ? 'text-emerald-700 underline decoration-emerald-300 underline-offset-2' : 'text-accent-ink underline'}
          >
            {lm[1]}
          </a>,
        );
      } else out.push(tok);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function jump(e: MouseEvent<HTMLElement>, id: string) {
  e.preventDefault();
  const root = e.currentTarget.closest('[data-md-root]');
  const el = root?.querySelector(`[id="${CSS.escape(id)}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

interface ListNode { text: string; checked?: boolean; children?: { ordered: boolean; items: ListNode[] } }

const LI = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function parseList(lines: string[], start: number): { node: { ordered: boolean; items: ListNode[] }; next: number } {
  const first = LI.exec(lines[start])!;
  const baseIndent = first[1].replace(/\t/g, '  ').length;
  const ordered = /\d/.test(first[2]);
  const items: ListNode[] = [];
  let i = start;
  while (i < lines.length) {
    const m = LI.exec(lines[i]);
    if (!m) break;
    const indent = m[1].replace(/\t/g, '  ').length;
    if (indent < baseIndent) break;
    if (indent > baseIndent) {
      const sub = parseList(lines, i);
      const parent = items[items.length - 1];
      if (parent) parent.children = sub.node;
      i = sub.next;
      continue;
    }
    const task = /^\[( |x|X)\]\s+(.*)$/.exec(m[3]);
    items.push(task ? { text: task[2], checked: task[1] !== ' ' } : { text: m[3] });
    i++;
  }
  return { node: { ordered, items }, next: i };
}

function renderList(node: { ordered: boolean; items: ListNode[] }, key: string, doc: boolean): ReactNode {
  const Tag = node.ordered ? 'ol' : 'ul';
  return (
    <Tag key={key} className={`space-y-1.5 pl-6 ${node.ordered ? 'list-decimal' : 'list-disc'} ${doc ? 'marker:text-emerald-700' : ''}`}>
      {node.items.map((it, j) => (
        <li key={j} className={it.checked !== undefined ? 'list-none -ml-5 flex gap-2' : ''}>
          {it.checked !== undefined && <input type="checkbox" checked={it.checked} readOnly className="mt-1.5 accent-emerald-600" aria-hidden />}
          <span>{inline(it.text, `${key}-${j}`, doc)}</span>
          {it.children && <div className="mt-1.5">{renderList(it.children, `${key}-${j}-c`, doc)}</div>}
        </li>
      ))}
    </Tag>
  );
}

const splitRow = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.includes('-');

export function Markdown({ text, variant = 'chat' }: { text: string; variant?: 'chat' | 'doc' }) {
  const doc = variant === 'doc';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;

  const h = {
    1: doc ? 'font-serif text-[1.9rem] leading-tight font-bold tracking-tight text-neutral-900 pb-3 mb-1 border-b-4 border-emerald-500' : 'pt-1 text-xl font-semibold',
    2: doc ? 'font-serif text-[1.35rem] font-bold text-neutral-900 pt-4 pb-1.5 border-b border-neutral-200' : 'pt-1 text-lg font-semibold',
    3: doc ? 'font-sans text-[1.05rem] font-semibold text-emerald-800 pt-2' : 'pt-1 text-base font-semibold',
  } as Record<number, string>;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    if (line.trimStart().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={k++} className={`overflow-x-auto rounded-xl border p-3 text-[13px] leading-relaxed ${doc ? 'border-neutral-200 bg-neutral-50 text-neutral-800' : 'border-line bg-surface-2'}`}><code>{code.join('\n')}</code></pre>,
      );
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push(<hr key={k++} className={doc ? 'my-2 border-neutral-200' : 'border-line'} />);
      i++;
      continue;
    }

    const hm = /^(#{1,6})\s+(.*)$/.exec(line);
    if (hm) {
      const level = Math.min(hm[1].length, 3);
      const content = hm[2].replace(/\s+#+\s*$/, '');
      blocks.push(
        <p key={k++} id={slugify(content)} className={`${h[level]} scroll-mt-4`}>
          {inline(content, `h${k}`, doc)}
        </p>,
      );
      i++;
      continue;
    }

    if (line.trimStart().startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) quote.push(lines[i++].replace(/^\s*>\s?/, ''));
      blocks.push(
        <blockquote key={k++} className={`rounded-r-xl border-l-4 px-4 py-2.5 ${doc ? 'border-emerald-500 bg-emerald-50 text-neutral-800' : 'border-accent bg-accent/5'}`}>
          {inline(quote.join(' '), `q${k}`, doc)}
        </blockquote>,
      );
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isSep(lines[i + 1])) {
      const head = splitRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(splitRow(lines[i++]));
      blocks.push(
        <div key={k++} className="overflow-x-auto">
          <table className={`w-full border-collapse text-[0.92em] ${doc ? 'text-neutral-800' : ''}`}>
            <thead>
              <tr>{head.map((c, j) => <th key={j} className={`border px-3 py-2 text-left font-semibold ${doc ? 'border-neutral-200 bg-emerald-50 text-emerald-900' : 'border-line bg-surface-2'}`}>{inline(c, `th${k}-${j}`, doc)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className={doc && ri % 2 ? 'bg-neutral-50' : ''}>
                  {r.map((c, j) => <td key={j} className={`border px-3 py-2 align-top ${doc ? 'border-neutral-200' : 'border-line'}`}>{inline(c, `td${k}-${ri}-${j}`, doc)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (LI.test(line)) {
      const { node, next } = parseList(lines, i);
      blocks.push(renderList(node, `ul${k++}`, doc));
      i = next;
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length && lines[i].trim() && !lines[i].trimStart().startsWith('```') && !/^(#{1,6})\s+/.test(lines[i]) &&
      !LI.test(lines[i]) && !lines[i].trimStart().startsWith('>') && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isSep(lines[i + 1]))
    ) para.push(lines[i++]);
    blocks.push(
      <p key={k++}>
        {para.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p, `p${k}-${j}`, doc)}</Fragment>)}
      </p>,
    );
  }

  return (
    <div data-md-root className={doc ? 'space-y-4 font-serif text-[16px] leading-[1.75] text-neutral-800' : 'space-y-3 text-[15px] leading-relaxed'}>
      {blocks}
    </div>
  );
}
