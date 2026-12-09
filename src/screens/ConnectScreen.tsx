import { useEffect, useState } from 'react';
import { Screen, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { CONNECTORS, readEnabledTools, writeEnabledTools } from '../connectors/catalog';

export function ConnectScreen() {
  const [enabled, setEnabled] = useState<string[]>(readEnabledTools);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const press = (id: string) => {
    const c = CONNECTORS.find((x) => x.id === id);
    if (!c) return;
    if (c.kind === 'oauth') {
      setToast(`${c.name} isn't available yet. It arrives with the connectors update.`);
      return;
    }
    const next = enabled.includes(id) ? enabled.filter((x) => x !== id) : [...enabled, id];
    setEnabled(next);
    writeEnabledTools(next);
  };

  return (
    <Screen>
      <ScreenHeader title="Connectors" subtitle="Tools your agent can use" action={<AccountMenu />} />
      <ul className="space-y-3 px-4">
        {CONNECTORS.map((c) => {
          const on = c.kind === 'builtin' && enabled.includes(c.id);
          return (
            <li key={c.id} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${c.logo ? 'bg-surface-2' : c.tone}`}>
                {c.logo ? <img src={c.logo} alt="" className="h-7 w-7 object-contain" /> : <c.icon className="h-6 w-6" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">{c.name}</p>
                <p className="text-sm text-muted">{c.description}</p>
              </div>
              <button
                type="button"
                onClick={() => press(c.id)}
                className={`h-12 shrink-0 rounded-full px-6 font-semibold transition ${
                  on ? 'border border-accent/60 text-accent-ink hover:bg-accent/10' : 'bg-accent text-on-accent hover:bg-accent-hover'
                }`}
              >
                {on ? 'Connected' : 'Connect'}
              </button>
            </li>
          );
        })}
      </ul>

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 text-sm shadow-2xl lg:bottom-8">
          {toast}
        </div>
      )}
    </Screen>
  );
}
