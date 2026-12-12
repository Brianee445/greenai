import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { adminCall } from '../services/ops';
import { useAdminData } from '../hooks/useAdminData';
import { ErrorBanner, PageHead, Panel } from '../components/OpsUi';

interface Flag { flag_key: string; description: string | null; enabled: boolean }
const CORE = ['maintenance_mode', 'disable_web_search', 'disable_image_generation', 'disable_connectors'];

export function FeatureFlagsPage() {
  const { data, loading, error, reload } = useAdminData(() => adminCall<{ flags: Flag[] }>('v1-admin-flags'));
  const [msg, setMsg] = useState('');
  const [key, setKey] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState('');

  const act = async (id: string, body: Record<string, unknown>) => {
    setBusy(id);
    setMsg('');
    try {
      await adminCall('v1-admin-flags', { method: 'POST', body });
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHead title="Feature flags" subtitle="Kill switches and switches for the whole platform. Changes apply within 30 seconds." onRefresh={reload} loading={loading} />
      <ErrorBanner message={error || msg} onRetry={reload} />
      <Panel title="Flags">
        <ul className="divide-y divide-gray-700">
          {(data?.flags ?? []).map((f) => (
            <li key={f.flag_key} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm text-gray-100">{f.flag_key}</p>
                <p className="text-xs text-gray-500">{f.description || 'No description'}</p>
              </div>
              <button
                role="switch"
                aria-checked={f.enabled}
                disabled={busy === f.flag_key}
                onClick={() => act(f.flag_key, { flag_key: f.flag_key, enabled: !f.enabled })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${f.enabled ? 'bg-emerald-500' : 'bg-gray-600'}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${f.enabled ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
              {!CORE.includes(f.flag_key) && (
                <button aria-label="Delete flag" onClick={() => window.confirm(`Delete ${f.flag_key}?`) && act(f.flag_key, { flag_key: f.flag_key, delete: true })} className="text-gray-500 hover:text-red-400">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
          {!loading && !data?.flags.length && <li className="py-6 text-sm text-gray-500">No flags yet. Run migration 00021 to add the defaults.</li>}
        </ul>
      </Panel>
      <Panel title="New flag" subtitle="Custom flags are stored for your own use; the four core flags above are enforced by the agent.">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="flag_key" className="flex-1 border border-gray-700 bg-gray-900 px-3 py-2 font-mono text-sm outline-none focus:border-emerald-500" />
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="flex-[2] border border-gray-700 bg-gray-900 px-3 py-2 text-sm outline-none focus:border-emerald-500" />
          <button disabled={!key.trim()} onClick={() => act('new', { flag_key: key, description: desc, enabled: false }).then(() => { setKey(''); setDesc(''); })} className="flex items-center justify-center gap-2 bg-emerald-500 px-4 py-2 text-xs font-bold uppercase tracking-widest text-black disabled:opacity-40">
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
      </Panel>
    </div>
  );
}
