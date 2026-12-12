import { buildZip } from '../zipWrite';
import type { Align, Block, Doc, Meta, Run } from './model';
import { contactParts } from './html';

const x = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const hex = (c: string) => c.replace('#', '').toUpperCase();
const mix = (c: string, pct: number) => {
  // blend colour with white (pct = share of colour)
  const n = parseInt(hex(c), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * pct + 255 * (1 - pct)));
  return ch.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
};

const WIDTH = 9638; // A4 text width in twips with 20mm margins
const JC: Record<Align, string> = { left: 'left', center: 'center', right: 'right', justify: 'both' };

interface Ctx {
  meta: Meta;
  rels: { id: string; target: string }[];
  nums: number[]; // list id -> numId
  numCount: number;
}

interface RunStyle {
  color?: string;
  size?: number; // half-points
  bold?: boolean;
  caps?: boolean;
  spacing?: number;
  font?: string;
}

function runXml(r: Run, ctx: Ctx, st: RunStyle = {}): string {
  const props: string[] = [];
  const link = !!r.href && !r.href.startsWith('#');
  if (link) props.push('<w:rStyle w:val="Hyperlink"/>');
  const font = r.code ? 'Consolas' : st.font;
  if (font) props.push(`<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`);
  if (r.b || st.bold) props.push('<w:b/>');
  if (r.i) props.push('<w:i/>');
  if (st.caps) props.push('<w:caps/>');
  if (r.s) props.push('<w:strike/>');
  if (st.color && !link) props.push(`<w:color w:val="${st.color}"/>`);
  if (st.spacing) props.push(`<w:spacing w:val="${st.spacing}"/>`);
  if (st.size) props.push(`<w:sz w:val="${st.size}"/><w:szCs w:val="${st.size}"/>`);
  else if (r.code) props.push('<w:sz w:val="20"/>');
  if (r.code) props.push('<w:shd w:val="clear" w:color="auto" w:fill="F1F3F2"/>');
  const rpr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  const run = `<w:r>${rpr}<w:t xml:space="preserve">${x(r.t)}</w:t></w:r>`;
  if (!link) return run;
  const id = `rIdL${ctx.rels.length + 1}`;
  ctx.rels.push({ id, target: r.href! });
  return `<w:hyperlink r:id="${id}">${run}</w:hyperlink>`;
}

const linesXml = (lines: Run[][], ctx: Ctx, st?: RunStyle) =>
  lines.map((l, i) => (i ? '<w:r><w:br/></w:r>' : '') + l.map((r) => runXml(r, ctx, st)).join('')).join('');

interface PPr {
  style?: string;
  keepNext?: boolean;
  num?: { id: number; lvl: number };
  border?: string; // full pBdr inner xml
  shade?: string;
  before?: number;
  after?: number;
  line?: number;
  indent?: { left?: number; hanging?: number };
  align?: Align;
}

function pPr(p: PPr): string {
  const o: string[] = [];
  if (p.style) o.push(`<w:pStyle w:val="${p.style}"/>`);
  if (p.keepNext) o.push('<w:keepNext/>');
  if (p.num) o.push(`<w:numPr><w:ilvl w:val="${p.num.lvl}"/><w:numId w:val="${p.num.id}"/></w:numPr>`);
  if (p.border) o.push(`<w:pBdr>${p.border}</w:pBdr>`);
  if (p.shade) o.push(`<w:shd w:val="clear" w:color="auto" w:fill="${p.shade}"/>`);
  if (p.before !== undefined || p.after !== undefined || p.line) {
    o.push(`<w:spacing${p.before !== undefined ? ` w:before="${p.before}"` : ''}${p.after !== undefined ? ` w:after="${p.after}"` : ''}${p.line ? ` w:line="${p.line}" w:lineRule="auto"` : ''}/>`);
  }
  if (p.indent) o.push(`<w:ind${p.indent.left !== undefined ? ` w:left="${p.indent.left}"` : ''}${p.indent.hanging !== undefined ? ` w:hanging="${p.indent.hanging}"` : ''}/>`);
  if (p.align) o.push(`<w:jc w:val="${JC[p.align]}"/>`);
  return o.length ? `<w:pPr>${o.join('')}</w:pPr>` : '';
}

const para = (p: PPr, inner: string) => `<w:p>${pPr(p)}${inner}</w:p>`;

function tableXml(b: Extract<Block, { k: 'table' }>, ctx: Ctx): string {
  const n = Math.max(b.head.length, 1);
  const w = Math.floor(WIDTH / n);
  const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="D4D4D4"/>`;
  const cell = (runs: Run[], i: number, head: boolean, even: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? `<w:shd w:val="clear" w:color="auto" w:fill="${mix(ctx.meta.accent, 0.14)}"/>` : even ? '<w:shd w:val="clear" w:color="auto" w:fill="FAFAFA"/>' : ''}</w:tcPr>${para(
      { before: 40, after: 40, align: b.aligns[i] ?? 'left' },
      runs.map((r) => runXml(r, ctx, { size: 20, bold: head })).join(''),
    )}</w:tc>`;
  const row = (cells: Run[][], head: boolean, even: boolean) =>
    `<w:tr>${head ? '<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${Array.from({ length: n }, (_, i) => cell(cells[i] ?? [], i, head, even)).join('')}</w:tr>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${WIDTH}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${Array.from({ length: n }, () => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
    row(b.head, true, false) +
    b.rows.map((r, i) => row(r, false, i % 2 === 1)).join('') +
    `</w:tbl>` +
    para({ after: 60 }, '')
  );
}

function bodyXml(doc: Doc, ctx: Ctx): string {
  const out: string[] = [];
  const compactDoc = doc.meta.type !== 'report' && doc.meta.type !== 'doc';
  for (const b of doc.blocks) {
    switch (b.k) {
      case 'h': {
        const lvl = Math.min(b.level, 4);
        out.push(para({ style: `Heading${lvl}`, align: b.align }, b.runs.map((r) => runXml(r, ctx)).join('')));
        break;
      }
      case 'p':
        out.push(para({ align: b.align }, linesXml(b.lines, ctx)));
        break;
      case 'quote':
        out.push(para({ style: 'Quote', align: b.align }, linesXml(b.lines, ctx)));
        break;
      case 'code':
        out.push(
          para(
            { style: 'CodeBlock' },
            b.text
              .split('\n')
              .map((l, i) => (i ? '<w:r><w:br/></w:r>' : '') + `<w:r><w:t xml:space="preserve">${x(l)}</w:t></w:r>`)
              .join(''),
          ),
        );
        break;
      case 'hr':
        out.push(para({ border: '<w:bottom w:val="single" w:sz="6" w:space="1" w:color="D4D4D4"/>', before: 120, after: 120 }, ''));
        break;
      case 'pb':
        out.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        break;
      case 'table':
        out.push(tableXml(b, ctx));
        break;
      case 'li': {
        let id = 1;
        if (b.ordered) {
          if (!ctx.nums[b.list]) ctx.nums[b.list] = 2 + ctx.numCount++;
          id = ctx.nums[b.list];
        }
        const box = b.check === null ? '' : `<w:r><w:t xml:space="preserve">${b.check ? '☑' : '☐'} </w:t></w:r>`;
        out.push(para({ style: 'ListParagraph', num: { id, lvl: b.level }, align: b.align }, box + b.runs.map((r) => runXml(r, ctx)).join('')));
        break;
      }
    }
  }
  void compactDoc;
  return out.join('');
}

// ── Header / footer ────────────────────────────────────────────────────────
function letterheadXml(m: Meta, ctx: Ctx): string {
  const accent = hex(m.accent);
  const contact = contactParts(m);
  const org = (color: string) => (m.org ? [{ t: m.org, b: true } as Run] : []).map((r) => runXml(r, ctx, { size: 40, color, font: 'Calibri' })).join('');
  const tag = (color: string) => (m.tagline ? runXml({ t: m.tagline }, ctx, { size: 17, color, caps: true, spacing: 20, font: 'Calibri' }) : '');
  const small = (text: string) => runXml({ t: text }, ctx, { size: 18, color: '555555', font: 'Calibri' });
  const rule = (color: string, sz = 18) => `<w:bottom w:val="single" w:sz="${sz}" w:space="6" w:color="${color}"/>`;
  const out: string[] = [];
  if (m.letterhead === 'band') {
    out.push(para({ shade: accent, before: 0, after: 0, indent: { left: 0 } }, org('FFFFFF') || ''));
    if (m.tagline) out.push(para({ shade: accent, after: 0 }, tag('FFFFFF')));
    out.push(para({ align: 'center', before: 100, after: 160, border: rule('DDDDDD', 6) }, contact.map((c, i) => (i ? runXml({ t: '   |   ' }, ctx, { size: 18, color: accent }) : '') + small(c)).join('')));
  } else if (m.letterhead === 'center') {
    out.push(para({ align: 'center', after: 0 }, org(accent)));
    if (m.tagline) out.push(para({ align: 'center', after: 40 }, tag('6B6B6B')));
    out.push(para({ align: 'center', after: 200, border: rule(accent) }, contact.map((c, i) => (i ? runXml({ t: '   •   ' }, ctx, { size: 18, color: accent }) : '') + small(c)).join('')));
  } else {
    out.push(para({ after: 0 }, org(accent)));
    if (m.tagline) out.push(para({ after: 40 }, tag('6B6B6B')));
    // Contact details sit on one right-aligned line under the name, then the accent rule.
    out.push(para({ align: 'left', after: 200, border: rule(accent) }, contact.map((c, i) => (i ? runXml({ t: '   |   ' }, ctx, { size: 18, color: accent }) : '') + small(c)).join('')));
  }
  return out.join('');
}

const hdrWrap = (inner: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${inner}</w:hdr>`;
const ftrWrap = (inner: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${inner}</w:ftr>`;

function pageNumbers(color = '777777') {
  const rp = `<w:rPr><w:color w:val="${color}"/><w:sz w:val="16"/></w:rPr>`;
  const f = (instr: string) => `<w:fldSimple w:instr=" ${instr} "><w:r>${rp}<w:t>1</w:t></w:r></w:fldSimple>`;
  const t = (s: string) => `<w:r>${rp}<w:t xml:space="preserve">${s}</w:t></w:r>`;
  return t('Page ') + f('PAGE') + t(' of ') + f('NUMPAGES');
}

function styles(m: Meta): string {
  const accent = hex(m.accent);
  const body = m.font === 'serif' ? 'Georgia' : 'Calibri';
  const compact = m.type !== 'report' && m.type !== 'doc';
  const head = (id: string, name: string, size: number, color: string, extra = '', before = 280, after = 100) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>${extra}<w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${Number(id.slice(-1)) - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:b/><w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${body}" w:hAnsi="${body}" w:eastAsia="${body}" w:cs="${body}"/><w:sz w:val="${compact ? 22 : 23}"/><w:szCs w:val="${compact ? 22 : 23}"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${compact ? 120 : 160}" w:line="${compact ? 276 : 300}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${head('Heading1', 'heading 1', compact ? 32 : 48, '111111', compact ? '' : `<w:pBdr><w:bottom w:val="single" w:sz="24" w:space="4" w:color="${accent}"/></w:pBdr>`, 120, 200)}
${head('Heading2', 'heading 2', compact ? 26 : 32, '111111', '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="DDDDDD"/></w:pBdr>', 320, 100)}
${head('Heading3', 'heading 3', 24, accent, '', 240, 80)}
${head('Heading4', 'heading 4', 22, '111111', '', 200, 60)}
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="24" w:space="10" w:color="${accent}"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="${mix(m.accent, 0.08)}"/><w:spacing w:before="160" w:after="160"/><w:ind w:left="280" w:right="200"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="E3E3E3"/><w:left w:val="single" w:sz="4" w:space="4" w:color="E3E3E3"/><w:bottom w:val="single" w:sz="4" w:space="4" w:color="E3E3E3"/><w:right w:val="single" w:sz="4" w:space="4" w:color="E3E3E3"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F5F7F6"/><w:spacing w:before="120" w:after="160" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${accent}"/><w:u w:val="single"/></w:rPr></w:style>
</w:styles>`;
}

function numbering(ctx: Ctx): string {
  const bullets = ['•', '◦', '▪', '•'];
  const fmts = ['decimal', 'lowerLetter', 'lowerRoman', 'decimal'];
  const lvls = (kind: 'b' | 'o') =>
    [0, 1, 2, 3]
      .map(
        (i) =>
          `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${kind === 'b' ? 'bullet' : fmts[i]}"/><w:lvlText w:val="${kind === 'b' ? bullets[i] : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (i + 1) + 120}" w:hanging="360"/></w:pPr>${kind === 'b' ? '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:hint="default"/></w:rPr>' : ''}</w:lvl>`,
      )
      .join('');
  const nums = Array.from({ length: ctx.numCount }, (_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('b')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('o')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${nums}</w:numbering>`;
}

/** Builds a real .docx (Office Open XML) from the parsed document. */
export function buildDocx(doc: Doc, title: string): Blob {
  const m = doc.meta;
  const ctx: Ctx = { meta: m, rels: [], nums: [], numCount: 0 };
  const body = bodyXml(doc, ctx);
  const lh = m.hasLetterhead;

  const refs = [
    lh ? '<w:headerReference w:type="default" r:id="rIdH1"/><w:headerReference w:type="first" r:id="rIdH2"/>' : '',
    '<w:footerReference w:type="default" r:id="rIdF1"/>',
    lh ? '<w:footerReference w:type="first" r:id="rIdF2"/>' : '',
  ].join('');
  const sect = `<w:sectPr>${refs}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${lh ? 1134 : 1304}" w:right="1134" w:bottom="1247" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>${lh ? '<w:titlePg/>' : ''}</w:sectPr>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`;

  const accent = hex(m.accent);
  const slim = para(
    { align: 'right', after: 0, border: '<w:bottom w:val="single" w:sz="4" w:space="4" w:color="DDDDDD"/>' },
    runXml({ t: [m.org, title].filter(Boolean).join('  |  ') }, ctx, { size: 16, color: '777777', font: 'Calibri' }),
  );
  const footLeft = m.footer || [m.org, m.website].filter(Boolean).join('  |  ');
  const footer = (withPage: boolean) =>
    para(
      { align: withPage ? 'right' : 'center', after: 0 },
      (footLeft && !withPage ? runXml({ t: footLeft }, ctx, { size: 16, color: '777777', font: 'Calibri' }) : '') + (withPage ? pageNumbers() : ''),
    );

  const rels = [
    ['rIdS', 'styles', 'styles.xml'],
    ['rIdN', 'numbering', 'numbering.xml'],
    ...(lh ? [['rIdH1', 'header', 'header1.xml'], ['rIdH2', 'header', 'header2.xml'], ['rIdF2', 'footer', 'footer2.xml']] : []),
    ['rIdF1', 'footer', 'footer1.xml'],
  ]
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`)
    .concat(ctx.rels.map((r) => `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${x(r.target)}" TargetMode="External"/>`))
    .join('');

  const ct = (part: string, type: string) => `<Override PartName="/word/${part}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ct('document.xml', 'document.main')}${ct('styles.xml', 'styles')}${ct('numbering.xml', 'numbering')}${ct('footer1.xml', 'footer')}${lh ? ct('header1.xml', 'header') + ct('header2.xml', 'header') + ct('footer2.xml', 'footer') : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

  const files: { path: string; content: string }[] = [
    { path: '[Content_Types].xml', content: contentTypes },
    {
      path: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    },
    {
      path: 'docProps/core.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>Green AI</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`,
    },
    { path: 'word/document.xml', content: document },
    { path: 'word/styles.xml', content: styles(m) },
    { path: 'word/numbering.xml', content: numbering(ctx) },
    { path: 'word/_rels/document.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` },
    { path: 'word/footer1.xml', content: ftrWrap(footer(true)) },
  ];
  if (lh) {
    // Header parts are built after the body so their hyperlink ids cannot clash (none are used there).
    files.push({ path: 'word/header1.xml', content: hdrWrap(slim) });
    files.push({ path: 'word/header2.xml', content: hdrWrap(letterheadXml(m, ctx)) });
    files.push({ path: 'word/footer2.xml', content: ftrWrap(footer(false)) });
  }
  void accent;
  const zip = buildZip(files);
  return new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
