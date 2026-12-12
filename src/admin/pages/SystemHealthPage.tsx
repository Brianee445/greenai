import { useEffect } from 'react';
import { Activity, AlertTriangle, Clock, Database, Users } from 'lucide-react';
import { StatCard } from '../components/StatCard';
import { DoughnutChart } from '../components/DoughnutChart';
import { adminCall } from '../services/ops';
import { ago, useAdminData } from '../hooks/useAdminData';
import { ErrorBanner, PageHead, Panel, Pill } from '../components/OpsUi';

interface Health {
  checked_at: string;
  database: { ok: boolean; latency_ms: number };
  secrets: { name: string; set: boolean }[];
  runs_24h: { total: number; errors: number; error_rate: number; avg_seconds: number; by_status: Record<string, number>; by_provider: Record<string, number>; stuck: number };
  recent_errors: { id: string; error: string | null; provider: string | null; created_at: string }[];
  users: { total: number; banned: number };
  failed_admin_logins_24h: number;
  active_flags: string[];
}

export function SystemHealthPage() {
  const { data: h, loading, error, reload } = useAdminData(() => adminCall<Health>('v1-admin-health'));
  useEffect(() => {
    const t = window.setInterval(reload, 30000);
    return () => window.clearInterval(t);
  }, [reload]);
  const r = h?.runs_24h;
  const providers = Object.entries(r?.by_provider ?? {});

  return (
    <div className="space-y-6">
      <PageHead title="System health" subtitle={h ? `Checked ${ago(h.checked_at)}. Refreshes every 30 seconds.` : 'Checking...'} onRefresh={reload} loading={loading} />
      <ErrorBanner message={error} onRetry={reload} />
      {h && h.active_flags.length > 0 && (
        <div className="flex items-center gap-3 border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300"><AlertTriangle className="h-4 w-4" /> Active switches: {h.active_flags.join(', ')}</div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={<Database className="h-5 w-5 text-emerald-400" />} label="Database latency" value={h ? `${h.database.latency_ms} ms` : '-'} loading={loading && !h} />
        <StatCard icon={<Activity className="h-5 w-5 text-blue-400" />} label="Agent runs (24h)" value={r?.total ?? 0} loading={loading && !h} />
        <StatCard icon={<AlertTriangle className="h-5 w-5 text-red-400" />} label="Error rate" value={`${r?.error_rate ?? 0}%`} loading={loading && !h} />
        <StatCard icon={<Clock className="h-5 w-5 text-purple-400" />} label="Avg run time" value={`${r?.avg_seconds ?? 0}s`} loading={loading && !h} />
        <StatCard icon={<Users className="h-5 w-5 text-cyan-400" />} label="Users / banned" value={`${h?.users.total ?? 0} / ${h?.users.banned ?? 0}`} loading={loading && !h} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Configuration" subtitle="Secrets are shown as set or missing only.">
          <ul className="divide-y divide-gray-700 text-sm">
            {(h?.secrets ?? []).map((s) => (
              <li key={s.name} className="flex items-center justify-between py-2"><span className="font-mono text-gray-300">{s.name}</span><Pill ok={s.set}>{s.set ? 'set' : 'missing'}</Pill></li>
            ))}
            <li className="flex items-center justify-between py-2"><span className="text-gray-300">Failed admin sign-ins (24h)</span><Pill ok={(h?.failed_admin_logins_24h ?? 0) < 5}>{h?.failed_admin_logins_24h ?? 0}</Pill></li>
            <li className="flex items-center justify-between py-2"><span className="text-gray-300">Runs stuck over 10 min</span><Pill ok={(r?.stuck ?? 0) === 0}>{r?.stuck ?? 0}</Pill></li>
          </ul>
        </Panel>
        <Panel title="Model provider split (24h)">
          <div className="h-56">{providers.length ? <DoughnutChart labels={providers.map(([k]) => k)} values={providers.map(([, v]) => v)} /> : <p className="text-sm text-gray-500">No runs in the last 24 hours.</p>}</div>
          <p className="mt-2 text-xs text-gray-500">A high share on the fallback provider means the primary is rate limited or down.</p>
        </Panel>
      </div>
      <Panel title="Recent errors">
        <ul className="divide-y divide-gray-700 text-xs">
          {(h?.recent_errors ?? []).map((e) => (
            <li key={e.id} className="flex gap-3 py-2"><span className="w-16 shrink-0 text-gray-500">{ago(e.created_at)}</span><span className="w-16 shrink-0 text-gray-400">{e.provider ?? '-'}</span><span className="flex-1 break-words text-red-300">{e.error ?? 'Unknown error'}</span></li>
          ))}
          {!h?.recent_errors.length && <li className="py-4 text-gray-500">No errors recorded.</li>}
        </ul>
      </Panel>
    </div>
  );
}
