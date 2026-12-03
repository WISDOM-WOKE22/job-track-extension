/**
 * Background service worker: Google auth, Gmail sync, labels and notifications.
 * Data itself lives in chrome.storage.local (src/shared/store.ts) so every UI reads it directly.
 */
import { connect, disconnect, isConfigured } from '@/background/auth';
import { getEmailDetails } from '@/background/email-details';
import { fullSync, incrementalSync, relabel } from '@/background/sync';
import type { BackgroundRequest, BackgroundResponse } from '@/shared/messages';
import { actions, ensureLoaded } from '@/shared/store';
import { IDLE, writeSync } from '@/shared/sync-state';

const ALARM = 'jobs.incremental-sync';

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'update') void browser.storage.local.remove('onboarded'); // pre-store flag from early builds
  });

  // Every minute: pick up new mail via Gmail history (cheap when nothing changed).
  void browser.alarms.create(ALARM, { periodInMinutes: 1 });
  browser.alarms.onAlarm.addListener((a) => {
    if (a.name === ALARM) incrementalSync().catch((e) => console.warn('[jobs] incremental sync failed', e));
  });

  // Clicking a notification opens Gmail on the Jobs page for that application.
  browser.notifications.onClicked.addListener(async (id) => {
    const target = id.startsWith('jobs:') ? id.slice(5) : undefined;
    const open =
      target === 'review' ? { view: 'list', filter: 'review' } : { view: 'board', selectedId: target };
    await browser.storage.local.set({ 'jobs.pendingOpen': { ...open, at: Date.now() } });
    const [tab] = await browser.tabs.query({ url: 'https://mail.google.com/*' });
    if (tab?.id) {
      await browser.tabs.update(tab.id, { active: true });
      if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
    } else await browser.tabs.create({ url: 'https://mail.google.com/mail/u/0/#inbox' });
    void browser.notifications.clear(id);
  });

  browser.runtime.onMessage.addListener((req: BackgroundRequest, _sender, sendResponse: (r: BackgroundResponse) => void) => {
    handle(req)
      .then(sendResponse)
      .catch((e: unknown) => sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) }));
    return true; // async response
  });
});

async function handle(req: BackgroundRequest): Promise<BackgroundResponse> {
  switch (req.type) {
    case 'connect': {
      if (!isConfigured()) return { ok: false, error: 'Google client ID missing. Add WXT_GOOGLE_CLIENT_ID to .env (see README).' };
      await writeSync({ ...IDLE, status: 'auth' });
      let account: string;
      try {
        account = await connect();
      } catch (e) {
        await writeSync({ status: 'error', error: e instanceof Error ? e.message : String(e) });
        throw e;
      }
      const d = await ensureLoaded();
      if (d.settings.account?.email !== account) actions.startFresh(account);
      void fullSync(account).catch(() => {}); // progress is reported through sync state
      return { ok: true, account };
    }
    case 'syncNow': {
      const d = await ensureLoaded();
      if (!d.settings.account) return { ok: false, error: 'Not connected' };
      await incrementalSync();
      return { ok: true };
    }
    case 'disconnect': {
      await disconnect();
      actions.disconnectAccount();
      await writeSync(IDLE);
      return { ok: true };
    }
    case 'relabel': {
      await relabel(req.gmailId, req.stage);
      return { ok: true };
    }
    case 'getEmail': {
      return { ok: true, email: await getEmailDetails(req.gmailId) };
    }
  }
}
