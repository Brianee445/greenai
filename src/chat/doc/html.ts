import type { Align, Block, Doc, Meta, Run } from './model';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function runsHtml(runs: Run[]): string {
  return runs
    .map((r) => {
      let h = esc(r.t);
      if (r.code) h = `<code>${h}</code>`;
      if (r.b) h = `<strong>${h}</strong>`;
      if (r.i) h = `<em>${h}</em>`;
      if (r.s) h = `<del>${h}</del>`;
      if (r.href) h = `<a href="${esc(r.href)}"${r.href.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}>${h}</a>`;
      return h;
    })
    .join('');
}

const linesHtml = (lines: Run[][]) => lines.map(runsHtml).join('<br>');
const al = (a?: Align) => (a ? ` style="text-align:${a}"` : '');

export function contactParts(m: Meta): string[] {
  return [m.address, m.phone, m.email, m.website].filter(Boolean);
}

export function letterheadHtml(m: Meta): string {
  if (!m.hasLetterhead) return '';
  const contact = contactParts(m);
  const name = m.org ? `<div class="lh-org">${esc(m.org)}</div>` : '';
  const tag = m.tagline ? `<div class="lh-tag">${esc(m.tagline)}</div>` : '';
  if (m.letterhead === 'band') {
    return `<header class="lh lh-band"><div class="lh-bar">${name}${tag}</div><div class="lh-contact">${contact.map(esc).join('<span class="sep">|</span>')}</div></header>`;
  }
  if (m.letterhead === 'center') {
    return `<header class="lh lh-center">${name}${tag}<div class="lh-contact">${contact.map(esc).join('<span class="sep">&bull;</span>')}</div></header>`;
  }
  return `<header class="lh lh-left"><div class="lh-main">${name}${tag}</div><div class="lh-contact">${contact.map((c) => `<div>${esc(c)}</div>`).join('')}</div></header>`;
}

export function blocksHtml(blocks: Block[]): string {
  const out: string[] = [];
  const stack: { tag: 'ul' | 'ol'; level: number }[] = [];
  const closeTo = (level: number) => {
    while (stack.length && stack[stack.length - 1].level > level) out.push(`</li></${stack.pop()!.tag}>`);
  };
  for (const b of blocks) {
    if (b.k !== 'li') closeTo(-1);
    switch (b.k) {
      case 'h':
        out.push(`<h${Math.min(b.level, 6)}${al(b.align)}>${runsHtml(b.runs)}</h${Math.min(b.level, 6)}>`);
        break;
      case 'p':
        out.push(`<p${al(b.align)}>${linesHtml(b.lines)}</p>`);
        break;
      case 'quote':
        out.push(`<blockquote${al(b.align)}>${linesHtml(b.lines)}</blockquote>`);
        break;
      case 'code':
        out.push(`<pre><code>${esc(b.text)}</code></pre>`);
        break;
      case 'hr':
        out.push('<hr>');
        break;
      case 'pb':
        out.push('<div class="pagebreak"></div>');
        break;
      case 'table':
        out.push(
          `<table><thead><tr>${b.head.map((c, i) => `<th style="text-align:${b.aligns[i] ?? 'left'}">${runsHtml(c)}</th>`).join('')}</tr></thead><tbody>${b.rows
            .map((r) => `<tr>${r.map((c, i) => `<td style="text-align:${b.aligns[i] ?? 'left'}">${runsHtml(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table>`,
        );
        break;
      case 'li': {
        const tag = b.ordered ? 'ol' : 'ul';
        closeTo(b.level);
        const top = stack[stack.length - 1];
        if (top && top.level === b.level) {
          if (top.tag === tag) out.push('</li>');
          else {
            out.push(`</li></${top.tag}>`);
            stack.pop();
          }
        }
        const now = stack[stack.length - 1];
        if (!now || now.level < b.level) {
          out.push(`<${tag}>`);
          stack.push({ tag, level: b.level });
        }
        const box = b.check === null ? '' : `<span class="chk">${b.check ? '&#9745;' : '&#9744;'}</span> `;
        out.push(`<li${al(b.align)}>${box}${runsHtml(b.runs)}`);
        break;
      }
    }
  }
  closeTo(-1);
  return out.join('\n');
}

export function docCss(m: Meta, scope: string): string {
  const a = m.accent;
  const serif = "Georgia,'Times New Roman',serif";
  const sans = "'Segoe UI',Calibri,Arial,Helvetica,sans-serif";
  const body = m.font === 'serif' ? serif : sans;
  const compact = m.type === 'letter' || m.type === 'memo' || m.type === 'resume';
  const S = scope;
  return `
${S}{font-family:${body};font-size:${compact ? '11pt' : '11.5pt'};line-height:${compact ? 1.55 : 1.7};color:#222;--a:${a}}
${S} *{box-sizing:border-box}
${S} h1{font-family:${sans};font-size:${compact ? '17pt' : '25pt'};line-height:1.15;margin:.2em 0 .6em;color:#111;${compact ? '' : `padding-bottom:.3em;border-bottom:4px solid var(--a)`}}
${S} h2{font-family:${sans};font-size:${compact ? '13pt' : '15.5pt'};margin:1.5em 0 .45em;padding-bottom:.22em;border-bottom:1px solid #e3e3e3;color:#111;page-break-after:avoid}
${S} h3{font-family:${sans};font-size:12pt;margin:1.25em 0 .35em;color:var(--a);page-break-after:avoid}
${S} h4,${S} h5,${S} h6{font-family:${sans};font-size:11pt;margin:1em 0 .3em}
${S} p{margin:${compact ? '.55em 0' : '.75em 0'}}
${S} a{color:var(--a)}
${S} ul,${S} ol{padding-left:1.5em;margin:.5em 0}${S} li{margin:.22em 0}${S} li::marker{color:var(--a)}
${S} .chk{font-family:${sans}}
${S} blockquote{margin:1em 0;padding:.6em 1em;border-left:4px solid var(--a);background:color-mix(in srgb,var(--a) 8%,white);border-radius:0 8px 8px 0}
${S} table{border-collapse:collapse;width:100%;margin:1em 0;font-size:10.5pt;page-break-inside:avoid}
${S} th{background:color-mix(in srgb,var(--a) 12%,white);color:#111;text-align:left}
${S} td,${S} th{border:1px solid #d4d4d4;padding:6px 10px;vertical-align:top}
${S} tbody tr:nth-child(even){background:#fafafa}
${S} pre{background:#f5f7f6;border:1px solid #e3e3e3;border-radius:6px;padding:11px;overflow:auto;font-size:9.5pt;line-height:1.5;white-space:pre-wrap}
${S} code{font-family:Consolas,'Courier New',monospace;background:#f1f3f2;padding:1px 4px;border-radius:3px;font-size:.9em}
${S} pre code{background:none;padding:0}
${S} hr{border:0;border-top:1px solid #ddd;margin:1.4em 0}
${S} .pagebreak{height:0;break-after:page;page-break-after:always;border-top:1px dashed #cfcfcf;margin:2em 0}
${S} .lh{font-family:${sans};margin:0 0 1.6em}
${S} .lh-org{font-size:20pt;font-weight:700;letter-spacing:.01em;color:var(--a);line-height:1.1}
${S} .lh-tag{font-size:9pt;letter-spacing:.14em;text-transform:uppercase;color:#6b6b6b;margin-top:.35em}
${S} .lh-contact{font-size:9pt;color:#555;line-height:1.5}
${S} .lh-left{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;padding-bottom:.8em;border-bottom:3px solid var(--a)}
${S} .lh-left .lh-contact{text-align:right}
${S} .lh-center{text-align:center;padding-bottom:.8em;border-bottom:3px solid var(--a)}
${S} .lh-center .lh-contact{margin-top:.5em}
${S} .sep{margin:0 .6em;color:var(--a)}
${S} .lh-band .lh-bar{background:var(--a);color:#fff;padding:14px 20px;border-radius:2px}
${S} .lh-band .lh-org{color:#fff}${S} .lh-band .lh-tag{color:rgba(255,255,255,.85)}
${S} .lh-band .lh-contact{text-align:center;padding:.6em 0 0;border-bottom:1px solid #ddd;padding-bottom:.7em}
`;
}

/** The document body: letterhead first, then content. Every string is escaped. */
export const docInnerHtml = (doc: Doc) => letterheadHtml(doc.meta) + blocksHtml(doc.blocks);

/** Full page for printing / saving as PDF or HTML. */
export function pageHtml(doc: Doc, title: string): string {
  const m = doc.meta;
  const foot = m.footer || [m.org, m.website].filter(Boolean).join('  |  ');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4;margin:20mm 20mm 22mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt Arial,sans-serif;color:#777}${foot ? `@bottom-left{content:"${foot.replace(/["\\\n]/g, ' ')}";font:8pt Arial,sans-serif;color:#777}` : ''}}
body{margin:0;background:#fff}
.doc{max-width:790px;margin:36px auto;padding:0 28px}
${docCss(m, '.doc')}
@media print{.doc{margin:0;padding:0;max-width:none}a{color:inherit;text-decoration:none}.pagebreak{border:0;margin:0}}
</style></head><body><main class="doc">${docInnerHtml(doc)}</main></body></html>`;
}
