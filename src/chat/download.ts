import type { Artifact } from './artifacts';

export function save(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const MIME: Record<string, string> = { html: 'text/html', svg: 'image/svg+xml', md: 'text/markdown', json: 'application/json', css: 'text/css' };

export function downloadArtifact(a: Artifact) {
  const ext = a.filename.split('.').pop() ?? 'txt';
  save(new Blob([a.content], { type: `${MIME[ext] ?? 'text/plain'};charset=utf-8` }), a.filename);
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const slug = (t: string) => t.toLowerCase().replace(/[`*_~[\]()]/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

/** Markdown to HTML for exported documents: headings, nested lists, tables, quotes, rules, code. */
export function markdownToHtml(md: string): string {
  const inline = (t: string) =>
    escapeHtml(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((#[^)\s]+|https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const out: string[] = [];
  const stack: { tag: 'ul' | 'ol'; indent: number }[] = [];
  const closeTo = (indent: number) => {
    while (stack.length && stack[stack.length - 1].indent > indent) out.push(`</li></${stack.pop()!.tag}>`);
  };
  const closeAll = () => closeTo(-1);
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let code = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimStart().startsWith('```')) { closeAll(); out.push(code ? '</pre>' : '<pre>'); code = !code; continue; }
    if (code) { out.push(escapeHtml(line)); continue; }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const indent = li[1].replace(/\t/g, '  ').length;
      const tag = /\d/.test(li[2]) ? 'ol' : 'ul';
      const top = stack[stack.length - 1];
      if (!top || indent > top.indent) { out.push(`<${tag}>`); stack.push({ tag, indent }); }
      else { closeTo(indent); out.push('</li>'); }
      const task = /^\[( |x|X)\]\s+(.*)$/.exec(li[3]);
      out.push(`<li>${task ? `<input type="checkbox" disabled ${task[1] !== ' ' ? 'checked' : ''}> ${inline(task[2])}` : inline(li[3])}`);
      continue;
    }
    closeAll();
    if (!line.trim()) continue;
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { const t = h[2].replace(/\s+#+\s*$/, ''); out.push(`<h${h[1].length} id="${slug(t)}">${inline(t)}</h${h[1].length}>`); continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push('<hr>'); continue; }
    if (line.trimStart().startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      i--;
      out.push(`<blockquote>${inline(q.join(' '))}</blockquote>`);
      continue;
    }
    if (line.includes('|') && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      const cells = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => inline(c.trim()));
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      i--;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    out.push(`<p>${inline(line)}</p>`);
  }
  closeAll();
  if (code) out.push('</pre>');
  return out.join('\n');
}

const DOC_CSS = `
@page{size:A4;margin:22mm 20mm}
*{box-sizing:border-box}
body{font-family:Georgia,'Times New Roman',serif;font-size:11.5pt;line-height:1.7;color:#262626;max-width:780px;margin:40px auto;padding:0 28px}
h1{font-size:26pt;line-height:1.15;margin:0 0 .6em;padding-bottom:.35em;border-bottom:4px solid #22c55e;color:#111}
h2{font-size:16pt;margin:1.6em 0 .5em;padding-bottom:.25em;border-bottom:1px solid #e5e5e5;color:#111;page-break-after:avoid}
h3{font-family:Arial,Helvetica,sans-serif;font-size:12.5pt;margin:1.3em 0 .4em;color:#166534;page-break-after:avoid}
h4,h5,h6{font-family:Arial,Helvetica,sans-serif;margin:1.1em 0 .3em}
p{margin:.7em 0}
a{color:#15803d}
ul,ol{padding-left:1.5em}li{margin:.25em 0}li::marker{color:#15803d}
blockquote{margin:1em 0;padding:.6em 1em;border-left:4px solid #22c55e;background:#f0fdf4;border-radius:0 8px 8px 0}
table{border-collapse:collapse;width:100%;margin:1em 0;font-size:10.5pt;page-break-inside:avoid}
th{background:#ecfdf5;color:#065f46;text-align:left}
td,th{border:1px solid #d4d4d4;padding:7px 11px;vertical-align:top}
tbody tr:nth-child(even){background:#fafafa}
pre{background:#f6f8f7;border:1px solid #e5e5e5;border-radius:8px;padding:12px;overflow:auto;font-size:9.5pt;line-height:1.5}
code{font-family:'Courier New',monospace;background:#f3f4f3;padding:1px 5px;border-radius:4px;font-size:.9em}
pre code{background:none;padding:0}
hr{border:0;border-top:1px solid #e5e5e5;margin:1.6em 0}
@media print{body{margin:0;padding:0;max-width:none}a{color:inherit;text-decoration:none}}
`;

export const documentHtml = (a: Artifact) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(a.title)}</title><style>${DOC_CSS}</style></head><body>${markdownToHtml(a.content)}</body></html>`;

/** Word opens HTML saved as .doc, so no library is needed. */
export function downloadAsWord(a: Artifact) {
  save(new Blob([documentHtml(a)], { type: 'application/msword' }), a.filename.replace(/\.[^.]+$/, '') + '.doc');
}

/** Opens the browser print dialog; "Save as PDF" is one of its destinations. */
export function printAsPdf(a: Artifact) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(documentHtml(a));
  w.document.close();
  w.focus();
  w.setTimeout(() => w.print(), 300);
  return true;
}

export function downloadAsHtml(a: Artifact) {
  save(new Blob([documentHtml(a)], { type: 'text/html;charset=utf-8' }), a.filename.replace(/\.[^.]+$/, '') + '.html');
}

/** Wraps JavaScript so it runs in a sandboxed frame and shows console output. */
export function jsRunnerDoc(code: string): string {
  const safe = code.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html><html><body style="margin:0;background:#0b0f0d;color:#d7f5e3;font:13px ui-monospace,monospace"><pre id="o" style="margin:0;padding:12px;white-space:pre-wrap"></pre><script>
const o=document.getElementById('o');const w=(c,a)=>{o.append(Object.assign(document.createElement('div'),{textContent:a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '),style:'color:'+c}))};
console.log=(...a)=>w('#d7f5e3',a);console.info=console.log;console.warn=(...a)=>w('#ffb020',a);console.error=(...a)=>w('#ff4d5e',a);
window.onerror=(m)=>w('#ff4d5e',[String(m)]);
try{${safe}\n}catch(e){w('#ff4d5e',[String(e)])}
<\/script></body></html>`;
}
