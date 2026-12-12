import { useSyncExternalStore } from 'react';

export interface Settings {
  /** smart = best model your plan allows; fast = quicker, lighter model */
  model: 'smart' | 'fast';
  /** let the agent read and save Memory when asked */
  memory: boolean;
  /** built-in plugin ids that are switched on */
  plugins: string[];
  customPlugins: { id: string; name: string; instructions: string; on: boolean }[];
  /** active design system: a preset id or 'custom' */
  design: string;
  customDesign: { name: string; primary: string; font: string; radius: string; notes: string };
}

const KEY = 'greenai-settings-v2';
const DEFAULTS: Settings = {
  model: 'smart',
  memory: true,
  plugins: [],
  customPlugins: [],
  design: '',
  customDesign: { name: '', primary: '#15803d', font: '', radius: '', notes: '' },
};
let cache: Settings | null = null;
const listeners = new Set<() => void>();

function read(): Settings {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) cache = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  cache ??= { ...DEFAULTS };
  return cache;
}

export const getSettings = read;

export function updateSettings(patch: Partial<Settings>): void {
  cache = { ...read(), ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, read);
}
