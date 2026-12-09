import { useSyncExternalStore } from 'react';

export interface Settings {
  /** smart = best model your plan allows; fast = quicker, lighter model */
  model: 'smart' | 'fast';
  /** let the agent read and save Memory when asked */
  memory: boolean;
}

const KEY = 'greenai-settings-v2';
const DEFAULTS: Settings = { model: 'smart', memory: true };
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
