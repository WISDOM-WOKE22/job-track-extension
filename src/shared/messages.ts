import type { EmailDetails, StageKey } from './types';

/** Requests the popup / Gmail UI send to the background worker. */
export type BackgroundRequest =
  | { type: 'connect' }
  | { type: 'disconnect' }
  | { type: 'syncNow' }
  | { type: 'relabel'; gmailId: string; stage: StageKey | 'not-job' }
  | { type: 'getEmail'; gmailId: string };

export type BackgroundResponse = { ok: true; account?: string; email?: EmailDetails } | { ok: false; error: string };

export function sendToBackground(req: BackgroundRequest): Promise<BackgroundResponse> {
  return browser.runtime.sendMessage(req) as Promise<BackgroundResponse>;
}
