import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { adminCall } from '../services/ops';
import { ago, useAdminData } from '../hooks/useAdminData';
import { ErrorBanner, PageHead, Panel, Pill } from '../components/OpsUi';

interface Log { id: string; admin_email: string | null; action: string; target_type: string; target_id: string | null; ip_address: string | null; created_at: string; metadata: Record<string, unknown> }
interface Evt { id: string; kind: string; ip_address: string | null; created_at: string }
interface Res { logs: Log[]; total: number; size: number; events: Evt[] }

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('');
  const [applied, setApplied] = useState('');
  const { data, loading, error, reload } = useAdminData(
    () => adminCall<Res>('v1-admin-audit', { query: { page, action: applied } }),
    [page, applied],
  );
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.size ?? 25)));

  return (
    <div className="space-y-6">
      <PageHead title="Audit logs" subtitle="Every admin action, plus sign-in attempts to this console." onRefresh={reload} loading={loading} />
      <ErrorBanner message={error} onRetry={reload} />
      <Panel
        title="Admin actions"
        subtitle={`${data?.total ?? 0} records`}
        action={
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(filter.trim()); }} className="flex gap-2">
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter action, e.g. user.ban" className="w-48 border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs outline-none focus:border-emerald-500" />
            <button className="border border-gray-700 px-3 text-xs uppercase tracking-widest text-gray-300 hover:border-emerald-500">Filter</button>
          </form>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-gray-500 uppercase tracking-widest"><tr><th className="py-2 pr-3">When</th><th className="pr-3">Admin</th><th className="pr-3">Action</th><th className="pr-3">Target</th><th>IP</th></tr></thead>
            <tbody className="divide-y divide-gray-700">
              {(data?.logs ?? []).map((l) => (
                <tr key={l.id} title={JSON.stringify(l.metadata)}>
                  <td className="py-2 pr-3 whitespace-nowrap text-gray-400">{ago(l.created_at)}</td>
                  <td className="pr-3 text-gray-300">{l.admin_email ?? 'passcode admin'}</td>
                  <td className="pr-3 font-mono text-emerald-400">{l.action}</td>
                  <td className="pr-3 text-gray-400">{l.target_type}{l.target_id ? ` / ${l.target_id.slice(0, 18)}` : ''}</td>
                  <td className="text-gray-500">{l.ip_address ?? '-'}</td>
                </tr>
              ))}
              {!loading && !data?.logs.length && <tr><td colSpan={5} className="py-8 text-center text-gray-500">No records.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-end gap-3 text-xs text-gray-400">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page" className="disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          Page {page} of {pages}
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page" className="disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </Panel>
      <Panel title="Security events" subtitle="Passcode attempts (5 wrong in 15 minutes locks that address)">
        <ul className="divide-y divide-gray-700 text-xs">
          {(data?.events ?? []).map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-2">
              <Pill ok={e.kind === 'admin_login'}>{e.kind === 'admin_login' ? 'sign in' : 'failed'}</Pill>
              <span className="flex-1 text-gray-400">{e.ip_address ?? 'unknown address'}</span>
              <span className="text-gray-500">{ago(e.created_at)}</span>
            </li>
          ))}
          {!data?.events.length && <li className="py-4 text-gray-500">Nothing recorded.</li>}
        </ul>
      </Panel>
    </div>
  );
}
