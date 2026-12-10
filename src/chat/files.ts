import type { ArchiveEntry, Attachment } from './types';
import { listZip, readZipEntry } from './zip';

const TEXT_EXT =
  'txt md csv tsv json jsonc yaml yml toml ini env xml html htm css scss less js jsx ts tsx mjs cjs py rb php java kt c h cpp hpp cs go rs swift dart sql sh bash zsh bat ps1 r lua vue svelte gradle properties log tex bib rst'.split(' ');
export const ACCEPT = 'image/*,application/pdf,.docx,.zip,' + TEXT_EXT.map((e) => '.' + e).join(',');

const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMAGE_B64 = 4 * 1024 * 1024;
const MAX_TEXT_CHARS = 60000;
const SKIP_DIRS = /(^|\/)(__MACOSX|node_modules|\.git|\.idea|\.vscode|dist|build|\.next|venv|\.venv|__pycache__)\//;

const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
const isTextName = (name: string) => TEXT_EXT.includes(extOf(name)) || /^(readme|license|makefile|dockerfile)$/i.test(name.split('/').pop() ?? '');

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });

async function pdfToText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let out = '';
  for (let p = 1; p <= doc.numPages && out.length < MAX_TEXT_CHARS; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    out += content.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n\n';
  }
  return out.trim();
}

const decodeEntities = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

async function docxToText(buf: ArrayBuffer): Promise<string> {
  const entries = await listZip(buf);
  const doc = entries.find((e) => e.path === 'word/document.xml');
  if (!doc) throw new Error('Not a Word document.');
  const xml = new TextDecoder().decode(await readZipEntry(buf, doc));
  return decodeEntities(
    xml
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<w:br\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Text the model should see for an attachment (also used to rebuild context for later turns). */
export function attachmentText(a: Attachment): string {
  if (a.source === 'zip' && a.entries) {
    const listing = a.entries.map((e) => `- ${e.path} (${e.size} bytes)`).join('\n');
    const bodies = a.entries.filter((e) => e.text).map((e) => `=== ${e.path} ===\n${e.text}`).join('\n\n');
    return `ZIP archive "${a.name}" with ${a.entries.length} files:\n${listing}\n\n${bodies}`.slice(0, MAX_TEXT_CHARS);
  }
  return a.text ?? '';
}

async function readZip(file: File): Promise<Attachment> {
  const buf = await file.arrayBuffer();
  const all = (await listZip(buf)).filter((e) => !e.path.endsWith('/') && !SKIP_DIRS.test(e.path));
  if (all.length === 0) throw new Error(`${file.name} is empty.`);
  const entries: ArchiveEntry[] = [];
  let budget = MAX_TEXT_CHARS - 2000;
  for (const e of all.slice(0, 400)) {
    const entry: ArchiveEntry = { path: e.path, size: e.size };
    if (isTextName(e.path) && e.size <= 300_000 && budget > 0) {
      try {
        const text = new TextDecoder().decode(await readZipEntry(buf, e));
        if (!text.includes('\u0000')) {
          entry.text = text;
          budget -= text.length;
        }
      } catch {
        /* unreadable entry: list only */
      }
    }
    entries.push(entry);
  }
  const listing = entries.map((e) => `- ${e.path} (${e.size} bytes)`).join('\n');
  const bodies = entries.filter((e) => e.text).map((e) => `=== ${e.path} ===\n${e.text}`).join('\n\n');
  const text = `ZIP archive "${file.name}" with ${all.length} files:\n${listing}\n\n${bodies}`.slice(0, MAX_TEXT_CHARS);
  return { name: file.name, kind: 'text', source: 'zip', text, entries };
}

/** Turn a picked file into an attachment, or throw a user-readable Error. */
export async function readAttachment(file: File): Promise<Attachment> {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 10 MB.`);
  const ext = extOf(file.name);

  if (IMAGE_MIMES.includes(file.type)) {
    const url = await readAsDataUrl(file);
    const data = url.slice(url.indexOf(',') + 1);
    if (data.length > MAX_IMAGE_B64) throw new Error(`${file.name} is too large. Try an image under 3 MB.`);
    return { name: file.name, kind: 'image', source: 'image', mime: file.type, data, preview: url };
  }

  if (ext === 'zip') {
    try {
      return await readZip(file);
    } catch (e) {
      throw new Error(e instanceof Error && e.message.startsWith('Not a valid') ? `${file.name} is not a valid zip file.` : `Could not read ${file.name}.`);
    }
  }

  if (ext === 'docx') {
    try {
      const text = await docxToText(await file.arrayBuffer());
      if (!text) throw new Error('empty');
      return { name: file.name, kind: 'text', source: 'docx', text: text.slice(0, MAX_TEXT_CHARS) };
    } catch {
      throw new Error(`Could not read ${file.name}. Older .doc files are not supported; save it as .docx.`);
    }
  }

  if (file.type === 'application/pdf' || ext === 'pdf') {
    let text = '';
    try {
      text = await pdfToText(file);
    } catch {
      throw new Error(`Could not read ${file.name}.`);
    }
    if (!text) throw new Error(`${file.name} has no readable text (it may be a scan).`);
    return { name: file.name, kind: 'text', source: 'pdf', text: text.slice(0, MAX_TEXT_CHARS) };
  }

  if (isTextName(file.name) || file.type.startsWith('text/')) {
    const text = (await file.text()).trim();
    if (!text) throw new Error(`${file.name} is empty.`);
    if (text.includes('\u0000')) throw new Error(`${file.name} looks like a binary file.`);
    return { name: file.name, kind: 'text', source: 'text', text: text.slice(0, MAX_TEXT_CHARS) };
  }

  throw new Error(`${file.name}: supported files are images, PDF, DOCX, ZIP and text or code files.`);
}
