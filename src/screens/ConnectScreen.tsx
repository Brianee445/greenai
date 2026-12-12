import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Screen, ScreenHeader } from '../shell/ui';
import { AccountMenu } from '../shell/AccountMenu';
import { CONNECTORS, readEnabledTools, writeEnabledTools, type ConnectorDef } from '../connectors/catalog';
import { DESIGNS, PLUGINS } from '../connectors/plugins';
import { connectMood, connectTelegram, connectZotero, connectionStatus, disconnect, linkTelegram, type Connections } from '../connectors/api';
import { updateSettings, useSettings } from '../settings/settings';

const TABS = [
  { id: 'connectors', label: 'Connectors' },
  { id: 'plugins', label: 'Plugins' },
  { id: 'design', label: 'Design' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const input = 'w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-accent';
const btn = 'h-11 shrink-0 rounded-full bg-accent px-5 text-sm font-semibold text-on-accent transition hover:bg-accent-hover disabled:opacity-50';
const ghost = 'h-11 shrink-0 rounded-full border border-line px-5 text-sm font-semibold transition hover:bg-surface-2';

export function ConnectScreen() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'connectors';

  return (
    <Screen>
      <ScreenHeader title="Connect" subtitle="Connectors, plugins and design systems" action={<AccountMenu />} />
      <div className="px-4">
        <div role="tablist" className="mb-4 flex rounded-full border border-line bg-surface p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setParams(t.id === 'connectors' ? {} : { tab: t.id }, { replace: true })}
              className={`flex-1 rounded-full py-2 text-sm font-semibold transition ${tab === t.id ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'connectors' ? <ConnectorsTab /> : tab === 'plugins' ? <PluginsTab /> : <DesignTab />}
      </div>
    </Screen>
  );
}

function Tile({ c }: { c: ConnectorDef }) {
  return (
    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${c.logo ? 'bg-surface-2' : c.tone}`}>
      {c.logo ? <img src={c.logo} alt="" className="h-7 w-7 object-contain" /> : <c.icon className="h-6 w-6" />}
    </span>
  );
}

function ConnectorsTab() {
  const [enabled, setEnabled] = useState<string[]>(readEnabledTools);
  const [conn, setConn] = useState<Connections>({});
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [token, setToken] = useState('');
  const [zid, setZid] = useState('');
  const [zkey, setZkey] = useState('');

  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(''), 5000);
    return () => window.clearTimeout(t);
  }, [msg]);

  const refresh = () => connectionStatus().then(setConn).catch(() => undefined);
  useEffect(() => {
    void refresh();
  }, []);

  const run = async (fn: () => Promise<unknown>, done?: () => void, ok = '') => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      await refresh();
      done?.();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const press = (c: ConnectorDef) => {
    setMsg('');
    if (c.kind === 'oauth') return setMsg(`${c.name} is not available yet.`);
    if (c.kind === 'builtin') {
      const next = enabled.includes(c.id) ? enabled.filter((x) => x !== c.id) : [...enabled, c.id];
      setEnabled(next);
      writeEnabledTools(next);
      return;
    }
    if (conn[c.id]) return setOpen(open === c.id ? '' : c.id);
    if (c.id === 'mood') return void run(connectMood);
    setOpen(open === c.id ? '' : c.id);
  };

  return (
    <>
      <ul className="space-y-3">
        {CONNECTORS.map((c) => {
          const info = conn[c.id];
          const on = c.kind === 'builtin' ? enabled.includes(c.id) : !!info;
          const label = c.kind === 'oauth' ? 'Soon' : on ? (c.kind === 'builtin' ? 'On' : 'Manage') : 'Connect';
          return (
            <li key={c.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-4">
                <Tile c={c} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-tight">{c.name}</p>
                  <p className="truncate text-sm text-muted">{info?.label ? `${info.label}${info.chat ? ` · ${info.chat}` : ''}` : c.description}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => press(c)}
                  className={`h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition ${
                    c.kind === 'oauth' ? 'bg-surface-2 text-muted' : on ? 'border border-accent/60 text-accent-ink hover:bg-accent/10' : 'bg-accent text-on-accent hover:bg-accent-hover'
                  }`}
                >
                  {label}
                </button>
              </div>

              {open === c.id && c.id === 'telegram' && (
                <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
                  {!info ? (
                    <>
                      <p className="text-muted">Open @BotFather in Telegram, send /newbot, then paste the bot token here. The token is stored on the server only.</p>
                      <input className={input} placeholder="Bot token" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
                      <button className={btn} disabled={busy || !token} onClick={() => void run(() => connectTelegram(token), () => { setToken(''); }, 'Bot connected. Now message it in Telegram, then tap Link my chat.')}>Connect bot</button>
                    </>
                  ) : (
                    <>
                      <p className="text-muted">
                        {info.linked
                          ? `Linked to ${info.chat || 'your chat'}. Approved Telegram messages from the agent are delivered there.`
                          : `Send any message to ${info.label} in Telegram, then tap Link so the agent knows where to deliver.`}
                      </p>
                      <div className="flex gap-2">
                        <button className={btn} disabled={busy} onClick={() => void run(linkTelegram, undefined, 'Linked. Telegram messages from the agent will now arrive in your chat.')}>{busy ? 'Checking...' : info.linked ? 'Re-link' : 'Link my chat'}</button>
                        <button className={ghost} disabled={busy} onClick={() => void run(() => disconnect('telegram'), () => setOpen(''))}>Disconnect</button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {open === c.id && c.id === 'zotero' && (
                <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
                  {!info ? (
                    <>
                      <p className="text-muted">In zotero.org, open Settings then Feeds/API. Copy your numeric user ID and create a key with read access to your library.</p>
                      <input className={input} placeholder="User ID (numbers)" inputMode="numeric" value={zid} onChange={(e) => setZid(e.target.value)} />
                      <input className={input} placeholder="API key" value={zkey} onChange={(e) => setZkey(e.target.value)} autoComplete="off" />
                      <button className={btn} disabled={busy || !zid || !zkey} onClick={() => void run(() => connectZotero(zid, zkey), () => { setZkey(''); setOpen(''); }, 'Zotero connected.')}>Connect Zotero</button>
                    </>
                  ) : (
                    <>
                      <p className="text-muted">Ask the agent to find sources in your library and it will return APA references.</p>
                      <button className={ghost} disabled={busy} onClick={() => void run(() => disconnect('zotero'), () => setOpen(''))}>Disconnect</button>
                    </>
                  )}
                </div>
              )}

              {open === c.id && c.id === 'mood' && info && (
                <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
                  <p className="text-muted">Tell the agent how you feel ("log my mood as 6, tired") and ask for a summary of your week any time.</p>
                  <button className={ghost} disabled={busy} onClick={() => void run(() => disconnect('mood'), () => setOpen(''))}>Disconnect</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {msg && <p role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 text-sm shadow-2xl lg:bottom-8">{msg}</p>}
    </>
  );
}

function PluginsTab() {
  const s = useSettings();
  const [form, setForm] = useState({ name: '', instructions: '' });
  const toggle = (id: string) => updateSettings({ plugins: s.plugins.includes(id) ? s.plugins.filter((x) => x !== id) : [...s.plugins, id] });
  const addCustom = () => {
    if (!form.name.trim() || !form.instructions.trim()) return;
    updateSettings({ customPlugins: [...s.customPlugins, { id: crypto.randomUUID(), name: form.name.trim().slice(0, 60), instructions: form.instructions.trim().slice(0, 2000), on: true }].slice(0, 3) });
    setForm({ name: '', instructions: '' });
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Plugins change how Green AI focuses and writes. Turn on the ones you want.</p>
      {PLUGINS.map((p) => {
        const on = s.plugins.includes(p.id);
        return (
          <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={on} className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-left">
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${p.tone}`}><p.icon className="h-6 w-6" /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{p.name}</span><span className="text-sm text-muted">{p.description}</span></span>
            <span className={`grid h-7 w-7 place-items-center rounded-full border ${on ? 'border-accent bg-accent text-on-accent' : 'border-line'}`}>{on && <Check className="h-4 w-4" />}</span>
          </button>
        );
      })}
      {s.customPlugins.map((p) => (
        <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <button type="button" aria-pressed={p.on} onClick={() => updateSettings({ customPlugins: s.customPlugins.map((x) => (x.id === p.id ? { ...x, on: !x.on } : x)) })} className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${p.on ? 'border-accent bg-accent text-on-accent' : 'border-line'}`}>{p.on && <Check className="h-4 w-4" />}</button>
          <div className="min-w-0 flex-1"><p className="font-semibold leading-tight">{p.name}</p><p className="truncate text-sm text-muted">{p.instructions}</p></div>
          <button type="button" aria-label="Delete plugin" onClick={() => updateSettings({ customPlugins: s.customPlugins.filter((x) => x.id !== p.id) })} className="text-muted hover:text-danger"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      {s.customPlugins.length < 3 && (
        <div className="space-y-2 rounded-2xl border border-dashed border-line p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Plus className="h-4 w-4" /> Create your own</p>
          <input className={input} placeholder="Plugin name" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <textarea className={`${input} min-h-24`} placeholder="How should Green AI behave when this plugin is on?" maxLength={2000} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          <button className={btn} onClick={addCustom} disabled={!form.name.trim() || !form.instructions.trim()}>Add plugin</button>
        </div>
      )}
    </div>
  );
}

function DesignTab() {
  const s = useSettings();
  const c = s.customDesign;
  const setC = (patch: Partial<typeof c>) => updateSettings({ customDesign: { ...c, ...patch } });
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">A design system guides the pages, apps and documents Green AI builds for you. Pick one, or none.</p>
      {DESIGNS.map((d) => {
        const on = s.design === d.id;
        return (
          <button key={d.id} type="button" aria-pressed={on} onClick={() => updateSettings({ design: on ? '' : d.id })} className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-left">
            <span className="flex h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-line">
              {d.swatch.map((col) => <span key={col} className="flex-1" style={{ background: col }} />)}
            </span>
            <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{d.name}</span><span className="text-sm text-muted">{d.description}</span></span>
            <span className={`grid h-7 w-7 place-items-center rounded-full border ${on ? 'border-accent bg-accent text-on-accent' : 'border-line'}`}>{on && <Check className="h-4 w-4" />}</span>
          </button>
        );
      })}
      <div className={`space-y-2 rounded-2xl border p-4 ${s.design === 'custom' ? 'border-accent' : 'border-dashed border-line'}`}>
        <p className="text-sm font-semibold">Your own design system</p>
        <input className={input} placeholder="Name" maxLength={60} value={c.name} onChange={(e) => setC({ name: e.target.value })} />
        <div className="flex gap-2">
          <input type="color" aria-label="Primary colour" className="h-11 w-14 shrink-0 rounded-xl border border-line bg-surface-2 p-1" value={c.primary} onChange={(e) => setC({ primary: e.target.value })} />
          <input className={input} placeholder="Font (e.g. Poppins)" maxLength={60} value={c.font} onChange={(e) => setC({ font: e.target.value })} />
          <input className={`${input} max-w-24`} placeholder="Radius" maxLength={10} value={c.radius} onChange={(e) => setC({ radius: e.target.value })} />
        </div>
        <textarea className={`${input} min-h-20`} placeholder="Notes: tone, spacing, do and do not" maxLength={500} value={c.notes} onChange={(e) => setC({ notes: e.target.value })} />
        <button className={btn} disabled={!c.name.trim()} onClick={() => updateSettings({ design: s.design === 'custom' ? '' : 'custom' })}>{s.design === 'custom' ? 'Turn off' : 'Use this design'}</button>
      </div>
    </div>
  );
}
