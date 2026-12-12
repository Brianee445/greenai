import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Code2, Copy, Download, Eye, Play, X } from 'lucide-react';
import type { Artifact } from './artifacts';
import { CodeView } from './CodeView';
import { DocView } from './doc/DocView';
import { downloadArtifact, downloadAsHtml, downloadAsWord, jsRunnerDoc, printAsPdf } from './download';

const FRAME_SANDBOX = 'allow-scripts allow-modals allow-forms allow-popups allow-pointer-lock';

const isRunnable = (a: Artifact) => a.type === 'html' || a.type === 'svg' || /^(javascript|js)$/.test(a.language);
const hasPreview = (a: Artifact) => isRunnable(a) || a.type === 'markdown';

function Frame({ srcDoc, title }: { srcDoc: string; title: string }) {
  return <iframe title={title} sandbox={FRAME_SANDBOX} srcDoc={srcDoc} className="h-full w-full rounded-xl border border-line bg-white" />;
}

export function ArtifactPanel({ artifact, onClose, extra }: { artifact: Artifact; onClose: () => void; extra?: ReactNode }) {
  const streaming = !artifact.complete;
  const previewable = hasPreview(artifact);
  const [tab, setTab] = useState<'code' | 'preview'>('code');
  const [copied, setCopied] = useState(false);
  const [menu, setMenu] = useState(false);
  const [runKey, setRunKey] = useState(0);

  // Show the finished result as soon as a previewable artifact is complete (code first while it types).
  useEffect(() => {
    setTab(previewable && artifact.complete ? 'preview' : 'code');
    setMenu(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact.key, artifact.complete]);

  const srcDoc = useMemo(() => {
    if (artifact.type === 'html') return artifact.content;
    if (artifact.type === 'svg') return `<!doctype html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff">${artifact.content}</body>`;
    if (/^(javascript|js)$/.test(artifact.language)) return jsRunnerDoc(artifact.content);
    return '';
  }, [artifact.type, artifact.language, artifact.content]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const btn = 'flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium transition hover:bg-surface-2 disabled:opacity-50';

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg animate-fadeIn">
      <div className="flex items-center gap-2 border-b border-line px-3 py-3">
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line hover:bg-surface-2">
          <X className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{artifact.title}</p>
          <p className="truncate text-xs text-muted">
            {artifact.filename}
            {artifact.version > 1 ? ` · v${artifact.version}` : ''}
            {streaming ? ' · writing…' : ''}
          </p>
        </div>
        {extra}
      </div>

      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        {previewable && (
          <div className="flex rounded-full border border-line bg-surface-2 p-0.5" role="tablist">
            {([['code', 'Code', Code2], ['preview', artifact.type === 'markdown' ? 'Preview' : 'Run', artifact.type === 'markdown' ? Eye : Play]] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => {
                  setTab(id);
                  if (id === 'preview') setRunKey((k) => k + 1);
                }}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${tab === id ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => void copy()} className={btn}>
            {copied ? <Check className="h-4 w-4 text-accent-ink" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy'}
          </button>
          {artifact.type === 'markdown' ? (
            <div className="relative">
              <button type="button" disabled={streaming} onClick={() => setMenu((v) => !v)} className={btn} aria-expanded={menu}>
                <Download className="h-4 w-4" /> Download <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {menu && (
                <div className="absolute right-0 z-10 mt-1 w-52 rounded-xl border border-line bg-surface p-1 shadow-xl animate-popIn">
                  {[
                    ['PDF (print dialog)', () => printAsPdf(artifact)],
                    ['Word (.docx)', () => downloadAsWord(artifact)],
                    ['Markdown (.md)', () => downloadArtifact(artifact)],
                    ['Web page (.html)', () => downloadAsHtml(artifact)],
                  ].map(([label, fn]) => (
                    <button key={label as string} type="button" onClick={() => { (fn as () => void)(); setMenu(false); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2">
                      {label as string}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button type="button" disabled={streaming} onClick={() => downloadArtifact(artifact)} className={btn}>
              <Download className="h-4 w-4" /> Download
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 p-3 pt-1">
        {tab === 'code' || !previewable ? (
          <CodeView filename={artifact.filename} language={artifact.language} content={artifact.content} streaming={streaming} />
        ) : artifact.type === 'markdown' ? (
          <div className="h-full overflow-y-auto rounded-xl bg-neutral-200/70 p-2 sm:p-4 dark:bg-neutral-800/60">
            <article className="mx-auto min-h-full max-w-[820px] rounded-lg bg-white px-6 py-8 shadow-xl shadow-black/20 sm:px-12 sm:py-12">
              <DocView text={artifact.content} title={artifact.title} />
            </article>
          </div>
        ) : (
          <Frame key={runKey} srcDoc={srcDoc} title={artifact.title} />
        )}
      </div>
    </div>
  );
}
