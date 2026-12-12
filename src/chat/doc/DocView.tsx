import { useMemo } from 'react';
import { docCss, docInnerHtml } from './html';
import { parseDoc } from './model';

/** Paper-style preview. Every string is escaped by the renderer, so the HTML is safe to inject. */
export function DocView({ text, title }: { text: string; title?: string }) {
  const doc = useMemo(() => parseDoc(text, title), [text, title]);
  const html = useMemo(() => docInnerHtml(doc), [doc]);
  const css = useMemo(() => docCss(doc.meta, '.gdoc'), [doc]);
  return (
    <div className="mx-auto w-full max-w-[794px]">
      <style>{css}</style>
      <article className="gdoc rounded-lg bg-white px-5 py-7 shadow-lg shadow-black/20 sm:px-12 sm:py-12" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
