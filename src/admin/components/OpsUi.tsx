import type { ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export function Panel({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-gray-800 border border-gray-700 rounded-xl p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-200 uppercase tracking-widest">{title}</h3>
          {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && <button onClick={onRetry} className="underline">Retry</button>}
    </div>
  );
}

export function PageHead({ title, subtitle, onRefresh, loading }: { title: string; subtitle?: string; onRefresh?: () => void; loading?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h1 className="text-lg font-bold uppercase tracking-[0.2em] text-white">{title}</h1>
        {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
      </div>
      {onRefresh && (
        <button onClick={onRefresh} disabled={loading} className="flex items-center gap-2 border border-gray-700 px-3 py-2 text-xs uppercase tracking-widest text-gray-300 hover:border-emerald-500 hover:text-emerald-400 disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      )}
    </div>
  );
}

export const Pill = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>{children}</span>
);

export function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-gray-500">No data yet.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-3 text-xs">
          <span className="w-28 shrink-0 truncate text-gray-300">{r.label}</span>
          <span className="h-2 flex-1 bg-gray-900"><span className="block h-2 bg-emerald-500" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="w-10 text-right text-gray-400">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
