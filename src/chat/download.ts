import type { Artifact } from './artifacts';

function save(blob: Blob, filename: string) {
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

/** Minimal Markdown to HTML for documents (headings, lists, bold, code, paragraphs). */
export function markdownToHtml(md: string): string {
  const inline = (t: string) =>
    escapeHtml(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  let code = false;
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    if (line.trimStart().startsWith('```')) {
      closeList();
      out.push(code ? '</pre>' : '<pre>');
      code = !code;
      continue;
    }
    if (code) { out.push(escapeHtml(line)); continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    const ul = /^\s*[-*]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (h) { closeList(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
    else if (ul || ol) {
      const want = ul ? 'ul' : 'ol';
      if (list !== want) { closeList(); out.push(`<${want}>`); list = want; }
      out.push(`<li>${inline((ul ?? ol)![1])}</li>`);
    } else if (!line.trim()) closeList();
    else { closeList(); out.push(`<p>${inline(line)}</p>`); }
  }
  closeList();
  if (code) out.push('</pre>');
  return out.join('\n');
}

const DOC_CSS =
  'body{font-family:Georgia,"Times New Roman",serif;line-height:1.6;max-width:760px;margin:40px auto;padding:0 24px;color:#111}' +
  'h1,h2,h3{font-family:Arial,sans-serif;line-height:1.25}pre{background:#f4f4f4;padding:12px;overflow:auto}code{background:#f4f4f4;padding:1px 4px}' +
  'table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:6px 10px}';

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
