import type { Attachment } from './types';

export const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.csv';
const MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMAGE_B64 = 4 * 1024 * 1024;
const MAX_TEXT_CHARS = 30000;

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

/** Turn a picked file into an attachment, or throw a user-readable Error. */
export async function readAttachment(file: File): Promise<Attachment> {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 8 MB.`);

  if (IMAGE_MIMES.includes(file.type)) {
    const url = await readAsDataUrl(file);
    const data = url.slice(url.indexOf(',') + 1);
    if (data.length > MAX_IMAGE_B64) throw new Error(`${file.name} is too large. Try an image under 3 MB.`);
    return { name: file.name, kind: 'image', mime: file.type, data, preview: url };
  }

  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
    let text = '';
    try {
      text = await pdfToText(file);
    } catch {
      throw new Error(`Could not read ${file.name}.`);
    }
    if (!text) throw new Error(`${file.name} has no readable text (it may be a scan).`);
    return { name: file.name, kind: 'text', text: text.slice(0, MAX_TEXT_CHARS) };
  }

  if (/\.(txt|md|csv)$/.test(lower) || file.type.startsWith('text/')) {
    const text = (await file.text()).trim();
    if (!text) throw new Error(`${file.name} is empty.`);
    return { name: file.name, kind: 'text', text: text.slice(0, MAX_TEXT_CHARS) };
  }

  throw new Error(`${file.name}: only images, PDF, TXT, MD and CSV are supported.`);
}
