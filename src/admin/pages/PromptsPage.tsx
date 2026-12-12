import { useEffect, useState } from 'react';
import { AreaChart } from '../components/AreaChart';
import { adminCall } from '../services/ops';
import { ago, useAdminData } from '../hooks/useAdminData';
import { Bars, ErrorBanner, PageHead, Panel, Pill } from '../components/OpsUi';
import { StatCard } from '../components/StatCard';
import { FileText, Ruler } from 'lucide-react';

interface Res {
  total: number;
  avg_length: number;
  per_day: { date: string; count: number }[];
  top_terms: { term: string; count: number }[];
  recent: { id: string; email: string | null; task: string; status: string; created_at: string }[];
  prompt_addendum: string;
}

export function PromptsPage() {
  const { data, loading, error, reload } = useAdminData(() => adminCall<Res>('v1-admin-prompts'));
  const [notes, setNotes] = useState('');
  const [state, setState] = useState('');
  useEffect(() => { if (data) setNotes(data.prompt_addendum); }, [data]);

  const save = async () => {
    setState('Saving...');
    try {
      await adminCall('v1-admin-prompts', { method: 'POST', body: { prompt_addendum: notes } });
      setState('Saved. Live within 30 seconds.');
    } catch (e) {
      setState(e instanceof Error ? e.message : 'Failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHead title="Prompts" subtitle="What people ask the agent (last 30 days) and the operator notes added to its instructions." onRefresh={reload} loading={loading} />
      <ErrorBanner message={error} onRetry={reload} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard icon={<FileText className="h-5 w-5 text-emerald-400" />} label="Prompts (30d)" value={data?.total ?? 0} loading={loading && !data} />
        <StatCard icon={<Ruler className="h-5 w-5 text-blue-400" />} label="Avg length (chars)" value={data?.avg_length ?? 0} loading={loading && !data} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Prompts per day"><div className="h-56"><AreaChart data={(data?.per_day ?? []).map((d) => ({ date: d.date, amount: d.count }))} /></div></Panel>
        <Panel title="Top terms"><Bars rows={(data?.top_terms ?? []).slice(0, 12).map((t) => ({ label: t.term, value: t.count }))} /></Panel>
      </div>
      <Panel title="Operator notes" subtitle="Extra instructions appended to every agent run. The identity and safety rules always win. Max 3000 characters.">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={3000} rows={6} placeholder="Example: Prefer Nigerian English spelling. Mention the Pricing page when users ask about limits." className="w-full border border-gray-700 bg-gray-900 p-3 text-sm outline-none focus:border-emerald-500" />
        <div className="mt-3 flex items-center gap-3">
          <button onClick={save} className="bg-emerald-500 px-4 py-2 text-xs font-bold uppercase tracking-widest text-black">Save notes</button>
          <span className="text-xs text-gray-400">{state}</span>
        </div>
      </Panel>
      <Panel title="Recent prompts" subtitle="Truncated to 160 characters.">
        <ul className="divide-y divide-gray-700 text-xs">
          {(data?.recent ?? []).map((r) => (
            <li key={r.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
              <span className="w-16 shrink-0 text-gray-500">{ago(r.created_at)}</span>
              <span className="w-40 shrink-0 truncate text-gray-400">{r.email ?? 'unknown'}</span>
              <span className="flex-1 break-words text-gray-200">{r.task}</span>
              <Pill ok={r.status !== 'error'}>{r.status}</Pill>
            </li>
          ))}
          {!data?.recent.length && <li className="py-4 text-gray-500">No prompts yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}
