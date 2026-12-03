/**
 * Live status of Gmail sync, written by the background worker and read by the popup.
 * Kept separate from jobs data so progress updates don't rewrite the whole dataset.
 */
import { useEffect, useState } from 'react';

export type SyncStatus = 'idle' | 'auth' | 'running' | 'done' | 'error';

export interface SyncState {
  status: SyncStatus;
  /** 0 Connected · 1 Checking · 2 Finding · 3 Organizing · 4 Labels */
  phase: number;
  checked: number;
  total: number;
  found: number;
  /** AI pass: emails read by the model so far / to read. */
  analyzed?: number;
  toAnalyze?: number;
  companies: number;
  account?: string;
  error?: string;
  lastSyncAt?: string;
  /** Gmail history checkpoint for incremental sync. */
  historyId?: string;
}

export const SYNC_KEY = 'jobs.sync';
export const IDLE: SyncState = { status: 'idle', phase: 0, checked: 0, total: 0, found: 0, companies: 0 };

export async function readSync(): Promise<SyncState> {
  try {
    const r = await browser.storage.local.get(SYNC_KEY);
    return { ...IDLE, ...(r[SYNC_KEY] as Partial<SyncState> | undefined) };
  } catch {
    return IDLE;
  }
}

export async function writeSync(patch: Partial<SyncState>): Promise<SyncState> {
  const next = { ...(await readSync()), ...patch };
  await browser.storage.local.set({ [SYNC_KEY]: next });
  return next;
}

export function useSyncState(): SyncState | null {
  const [state, setState] = useState<SyncState | null>(null);
  useEffect(() => {
    let alive = true;
    void readSync().then((s) => alive && setState(s));
    const onChange = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local' && changes[SYNC_KEY]?.newValue) setState({ ...IDLE, ...(changes[SYNC_KEY].newValue as SyncState) });
    };
    try {
      browser.storage.onChanged.addListener(onChange);
    } catch {
      /* not in an extension context */
    }
    return () => {
      alive = false;
      try {
        browser.storage.onChanged.removeListener(onChange);
      } catch {
        /* noop */
      }
    };
  }, []);
  return state;
}
