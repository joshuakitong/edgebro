import { useSyncExternalStore } from 'react';

/**
 * The Live/Backtest switch and account filter, shared by every page and remembered in this
 * browser (it survives sign-out). A per-viewer preference, so localStorage is enough.
 */
export interface Scope {
  mode: 'live' | 'backtest';
  account: string | null;
}

const KEY = 'edgebro.scope';
const DEFAULT: Scope = { mode: 'live', account: null };

function read(): Scope {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Scope> | null;
    return {
      mode: raw?.mode === 'backtest' ? 'backtest' : 'live',
      account: typeof raw?.account === 'string' && raw.account ? raw.account : null,
    };
  } catch {
    return DEFAULT;
  }
}

let current: Scope = read();
const listeners = new Set<() => void>();

export function setScope(patch: Partial<Scope>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage blocked (private mode): the choice still holds until reload.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    current = read();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useScope(): [Scope, (patch: Partial<Scope>) => void] {
  const scope = useSyncExternalStore(subscribe, () => current);
  return [scope, setScope];
}
