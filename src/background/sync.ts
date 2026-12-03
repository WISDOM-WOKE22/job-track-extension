/**
 * Gmail → Jobs sync.
 *  - fullSync: first scan of the last 6 months (narrowed by SCAN_QUERY), with live progress.
 *  - incrementalSync: every minute via chrome.alarms, using Gmail history since the last checkpoint.
 * Push (Pub/Sub users.watch) needs a server endpoint and will arrive with the relay service;
 * it will simply trigger incrementalSync sooner, so this file stays the single sync path.
 */
import { STAGES } from '@/shared/stages';
import { actions, companyOf, ensureLoaded } from '@/shared/store';
import { readSync, writeSync } from '@/shared/sync-state';
import type { JobEmail, StageKey } from '@/shared/types';
import { triage } from './ai';
import { SCAN_QUERY } from './classify';
import { GmailError, gmail, mapLimit, type MessageMeta } from './gmail-api';

const MAX_SCAN = 600;
const LABEL_CACHE = 'jobs.labelIds';
let running: Promise<void> | null = null;

/** Only one sync at a time; later callers wait for the running one. */
function exclusive(fn: () => Promise<void>) {
  running ??= fn().finally(() => (running = null));
  return running;
}

async function fetchAll(ids: string[], onProgress?: (n: number) => void): Promise<MessageMeta[]> {
  const out = await mapLimit(ids, 6, (id) => gmail.getMessage(id).catch(() => null), onProgress);
  return out.filter((m): m is MessageMeta => m !== null);
}

/* ---------------------------------------------------------------- labels */

const labelName = (s: StageKey) => `Jobs/${s === 'offer' ? 'Offers' : STAGES[s].label}`;

async function labelIds(): Promise<Record<string, string>> {
  const cached = (await browser.storage.local.get(LABEL_CACHE))[LABEL_CACHE] as Record<string, string> | undefined;
  if (cached) return cached;
  const existing = (await gmail.labels()).labels;
  const map: Record<string, string> = {};
  const ensure = async (name: string) => (map[name] = existing.find((l) => l.name === name)?.id ?? (await gmail.createLabel(name)).id);
  await ensure('Jobs');
  for (const s of Object.keys(STAGES) as StageKey[]) await ensure(labelName(s));
  await browser.storage.local.set({ [LABEL_CACHE]: map });
  return map;
}

/** Add Jobs/<Stage> labels to newly classified emails (grouped into batch calls). */
async function applyLabels(emails: JobEmail[]) {
  const d = await ensureLoaded();
  if (!d.settings.applyLabels || emails.length === 0) return;
  try {
    const ids = await labelIds();
    const byStage = new Map<StageKey, string[]>();
    // Emails under review get their label when the user confirms them.
    for (const e of emails) if (e.gmailId && !e.review) byStage.set(e.stage, [...(byStage.get(e.stage) ?? []), e.gmailId]);
    for (const [stage, gmailIds] of byStage) {
      for (let i = 0; i < gmailIds.length; i += 500) await gmail.batchModify(gmailIds.slice(i, i + 500), [ids[labelName(stage)]!]);
    }
  } catch (e) {
    // Labels are a nice-to-have; a failure here must not fail the sync.
    if (e instanceof GmailError && e.status === 404) await browser.storage.local.remove(LABEL_CACHE);
    console.warn('[jobs] labelling failed', e);
  }
}

/** Move one email's Gmail label after a "Not right?" fix. */
export async function relabel(gmailId: string, stage: StageKey | 'not-job') {
  const d = await ensureLoaded();
  if (!d.settings.applyLabels) return;
  const ids = await labelIds();
  const all = (Object.keys(STAGES) as StageKey[]).map((s) => ids[labelName(s)]!).filter(Boolean);
  const add = stage === 'not-job' ? [] : [ids[labelName(stage)]!];
  await gmail.batchModify([gmailId], add, all.filter((id) => !add.includes(id)));
}

/* ---------------------------------------------------------------- notifications */

async function notify(emails: JobEmail[]) {
  const d = await ensureLoaded();
  const unsure = emails.filter((e) => e.review);
  if (unsure.length && Object.values(d.settings.notify).some(Boolean)) {
    await browser.notifications.create('jobs:review', {
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/128.png' as never),
      title: unsure.length === 1 ? '1 job email needs a quick check' : `${unsure.length} job emails need a quick check`,
      message: unsure.length === 1 ? unsure[0]!.subject : 'Not sure how to sort these. Open Jobs → Needs review.',
      priority: 0,
    });
  }
  for (const e of emails.filter((x) => !x.review).slice(0, 5)) {
    if (!d.settings.notify[e.stage]) continue;
    const app = d.applications.find((a) => a.id === e.applicationId);
    const company = app ? companyOf(d, app).name : e.from;
    await browser.notifications.create(`jobs:${e.applicationId}`, {
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/128.png' as never),
      title: `${STAGES[e.stage].label} · ${company}`,
      message: e.subject,
      priority: e.stage === 'offer' || e.stage === 'interview' ? 2 : 0,
    });
  }
}

/* ---------------------------------------------------------------- sync */

export function fullSync(account: string) {
  return exclusive(async () => {
    try {
      const profile = await gmail.profile();
      await writeSync({ status: 'running', phase: 1, checked: 0, total: 0, found: 0, analyzed: 0, toAnalyze: 0, companies: 0, account, error: undefined, historyId: profile.historyId });

      // 1 · Checking: collect candidate message ids
      const ids: string[] = [];
      let page: string | undefined;
      do {
        const r = await gmail.listMessages(SCAN_QUERY, page, 100);
        ids.push(...(r.messages ?? []).map((m) => m.id));
        page = r.nextPageToken;
        await writeSync({ total: ids.length });
      } while (page && ids.length < MAX_SCAN);

      // 2 · Finding: fetch metadata + classify
      await writeSync({ phase: 2, total: ids.length });
      let lastWrite = 0;
      const metas = await fetchAll(ids, (n) => {
        if (n - lastWrite >= 10 || n === ids.length) {
          lastWrite = n;
          void writeSync({ checked: n });
        }
      });
      const d = await ensureLoaded();
      const { incoming } = await triage(metas, d, (analyzed, toAnalyze) => void writeSync({ analyzed, toAnalyze }));
      await writeSync({ found: incoming.length });

      // 3 · Organizing: merge into applications
      await writeSync({ phase: 3 });
      const added = actions.ingest(incoming);
      const after = await ensureLoaded();
      await writeSync({ companies: new Set(after.applications.map((a) => a.companyId)).size });

      // 4 · Labels in Gmail
      await writeSync({ phase: 4 });
      await applyLabels(added);

      await writeSync({ status: 'done', phase: 5, lastSyncAt: new Date().toISOString() });
    } catch (e) {
      await writeSync({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  });
}

export function incrementalSync() {
  return exclusive(async () => {
    const state = await readSync();
    const d = await ensureLoaded();
    if (!d.settings.account || !state.historyId || state.status === 'running') return;
    let newIds: string[] = [];
    let historyId = state.historyId;
    try {
      let page: string | undefined;
      do {
        const r = await gmail.history(state.historyId, page);
        for (const h of r.history ?? []) for (const a of h.messagesAdded ?? []) newIds.push(a.message.id);
        historyId = r.historyId;
        page = r.nextPageToken;
      } while (page);
    } catch (e) {
      // Checkpoint too old (Gmail keeps ~1 week of history): fall back to a short search.
      if (e instanceof GmailError && e.status === 404) {
        newIds = ((await gmail.listMessages(`newer_than:3d ${SCAN_QUERY.replace('newer_than:180d', '')}`)).messages ?? []).map((m) => m.id);
        historyId = (await gmail.profile()).historyId;
      } else if (e instanceof Error && /Not signed in|sign-in|interaction/i.test(e.message)) {
        return; // token can't be renewed silently; the popup will ask the user to reconnect
      } else throw e;
    }
    newIds = [...new Set(newIds)];
    if (newIds.length) {
      const metas = await fetchAll(newIds);
      const { incoming } = await triage(metas, d);
      const added = actions.ingest(incoming);
      await applyLabels(added);
      await notify(added);
    }
    await writeSync({ historyId, lastSyncAt: new Date().toISOString() });
  });
}
