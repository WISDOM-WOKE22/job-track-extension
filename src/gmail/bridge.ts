import { useSyncExternalStore } from 'react';
import type { JobsView, StageFilter } from '@/features/jobs/store';

/**
 * Tiny shared store so separate islands (sidebar, email card, Jobs page) can talk.
 * Each island is its own React root, so React context can't span them.
 */
interface BridgeState {
  open: boolean;
  view: JobsView;
  selectedId: string | null;
  filter: StageFilter;
  /** Bumps on every open so the Jobs page remounts with the requested view/selection. */
  nonce: number;
}

let state: BridgeState = { open: false, view: 'board', selectedId: null, filter: 'all', nonce: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const bridge = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  openJobs(view: JobsView = 'board', selectedId: string | null = null, filter: StageFilter = 'all') {
    state = { open: true, view, selectedId, filter, nonce: state.nonce + 1 };
    emit();
  },
  close() {
    if (!state.open) return;
    state = { ...state, open: false };
    emit();
  },
};

export function useBridge() {
  return useSyncExternalStore(bridge.subscribe, bridge.get);
}
