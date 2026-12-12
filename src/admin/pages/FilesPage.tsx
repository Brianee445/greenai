import { FileArchive, HardDrive } from 'lucide-react';
import { AreaChart } from '../components/AreaChart';
import { DoughnutChart } from '../components/DoughnutChart';
import { StatCard } from '../components/StatCard';
import { adminCall } from '../services/ops';
import { ago, useAdminData } from '../hooks/useAdminData';
import { Bars, ErrorBanner, PageHead, Panel } from '../components/OpsUi';

interface Res {
  total_30d: number;
  total_bytes: number;
  by_type: { type: string; count: number }[];
  per_day: { date: string; count: number }[];
  top_users: { email: string; count: number }[];
  recent: { name: string; email: string | null; at: string }[];
}

export function FilesPage() {
  const { data, loading, error, reload } = useAdminData(() => adminCall<Res>('v1-admin-files'));
  const types = data?.by_type.slice(0, 8) ?? [];
  return (
    <div className="space-y-6">
      <PageHead title="Files" subtitle="Documents, archives and images attached to chats (last 30 days)." onRefresh={reload} loading={loading} />
      <ErrorBanner message={error} onRetry={reload} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard icon={<FileArchive className="h-5 w-5 text-emerald-400" />} label="Files attached (30d)" value={data?.total_30d ?? 0} loading={loading && !data} />
        <StatCard icon={<HardDrive className="h-5 w-5 text-blue-400" />} label="Stored (legacy uploads)" value={`${Math.round((data?.total_bytes ?? 0) / 1024)} KB`} loading={loading && !data} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Files per day"><div className="h-56"><AreaChart data={(data?.per_day ?? []).map((d) => ({ date: d.date, amount: d.count }))} /></div></Panel>
        <Panel title="By type"><div className="h-56">{types.length ? <DoughnutChart labels={types.map((t) => `.${t.type}`)} values={types.map((t) => t.count)} /> : <p className="text-sm text-gray-500">No files yet.</p>}</div></Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Top uploaders"><Bars rows={(data?.top_users ?? []).map((u) => ({ label: u.email, value: u.count }))} /></Panel>
        <Panel title="Recent files">
          <ul className="divide-y divide-gray-700 text-xs">
            {(data?.recent ?? []).map((f, i) => (
              <li key={i} className="flex gap-3 py-2"><span className="w-14 shrink-0 text-gray-500">{ago(f.at)}</span><span className="flex-1 truncate text-gray-200">{f.name}</span><span className="w-32 shrink-0 truncate text-gray-500">{f.email ?? ''}</span></li>
            ))}
            {!data?.recent.length && <li className="py-4 text-gray-500">Nothing yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
