import type { Artifact } from './artifacts';
import { buildDocx } from './doc/docx';
import { pageHtml } from './doc/html';
import { parseDoc } from './doc/model';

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

const docOf = (a: Artifact) => parseDoc(a.content, a.title);
export const documentHtml = (a: Artifact) => pageHtml(docOf(a), a.title);

/** A real .docx file (Office Open XML), with the letterhead, headers, footers and page numbers. */
export function downloadAsWord(a: Artifact) {
  save(buildDocx(docOf(a), a.title), a.filename.replace(/\.[^.]+$/, '') + '.docx');
}

/** Opens the browser print dialog; "Save as PDF" is one of its destinations. */
export function printAsPdf(a: Artifact) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(documentHtml(a));
  w.document.close();
  w.focus();
  w.setTimeout(() => w.print(), 400);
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
