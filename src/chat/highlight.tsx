import type { ReactNode } from 'react';

const KEYWORDS = new Set(
  ('abstract and as async await break case catch class const continue def default del do elif else enum except export extends ' +
    'false final finally fn for from func function if implements import in interface is lambda let match mod new nil none not null ' +
    'of or package pass private protected pub public raise return self static struct super switch this throw trait true try type ' +
    'typeof undefined use using var void while with yield').split(' '),
);

const TOKEN =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(<\/?[a-zA-Z][\w-]*)/g;

/** Small generic highlighter: comments, strings, numbers, keywords, tags. Good enough for a preview. */
export function highlightLine(line: string, language: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  const hashComments = /^(python|py|bash|sh|shell|ruby|rb|yaml|yml|toml|r)$/.test(language);
  for (const m of line.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) out.push(line.slice(last, i));
    const [tok, comment, str, num, word, tag] = m;
    let cls = '';
    if (comment) {
      cls = comment.startsWith('#') && !hashComments ? '' : 'text-muted italic';
    } else if (str) cls = 'text-amber-400';
    else if (num) cls = 'text-sky-400';
    else if (word && KEYWORDS.has(word)) cls = 'text-fuchsia-400';
    else if (tag) cls = 'text-accent-ink';
    out.push(cls ? <span key={k++} className={cls}>{tok}</span> : tok);
    last = i + tok.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}
