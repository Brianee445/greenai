import { useEffect, useRef } from 'react';
import { highlightLine } from './highlight';

/** Editor-style code view: file tab, line numbers, monospace, follows the cursor while text streams in. */
export function CodeView({
  filename,
  language,
  content,
  streaming,
}: {
  filename: string;
  language: string;
  content: string;
  streaming: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const lines = content.split('\n');

  useEffect(() => {
    const el = scroller.current;
    if (streaming && el) el.scrollTop = el.scrollHeight;
  }, [content, streaming]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-[#0b100e] text-[13px] text-[#d7f5e3]">
      <div className="flex items-center gap-2 border-b border-white/10 bg-white/5 px-3 py-2 text-xs">
        <span className="flex gap-1.5" aria-hidden>
          <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="ml-2 rounded-md bg-black/40 px-2.5 py-1 font-mono text-[#d7f5e3]">{filename}</span>
        <span className="ml-auto text-[#7fa593]">{lines.length} lines</span>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto py-2 font-mono leading-6">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, i) => (
              <tr key={i}>
                <td className="w-10 select-none whitespace-nowrap pl-3 pr-3 text-right align-top text-[#4c6d5d]">{i + 1}</td>
                <td className="whitespace-pre pr-4">
                  {highlightLine(line, language)}
                  {streaming && i === lines.length - 1 && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 bg-accent animate-pulse" />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
