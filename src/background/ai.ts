/**
 * AI triage from the extension's side.
 *
 *   Gmail metadata ─► mightBeJob (loose gate) ─► full body ─► relay /v1/triage (batches of 8)
 *        └─ relay off / unreachable / per-email failure ─► keyword rules (classify.ts)
 *
 * The extension owns Gmail access; the relay only sees the text of likely job emails, processes
 * them in memory and returns structured results. Nothing is stored server-side.
 */
import type { KnownApplication, TriageEmail, TriageRequest, TriageResponse, TriageResult } from '@/shared/ai-contract';
import type { IncomingEmail, JobsData } from '@/shared/types';
import { classify, mightBeJob, parseFrom } from './classify';
import { bodyForAi } from './email-details';
import { gmail, header, mapLimit, type MessageMeta } from './gmail-api';

const RELAY_URL = (import.meta.env.WXT_RELAY_URL as string | undefined)?.trim().replace(/\/$/, '');
const RELAY_TOKEN = (import.meta.env.WXT_RELAY_TOKEN as string | undefined)?.trim();
const BATCH = 8;

export const relayConfigured = () => Boolean(RELAY_URL && RELAY_TOKEN);

async function postTriage(body: TriageRequest): Promise<TriageResponse> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  try {
    const res = await fetch(`${RELAY_URL}/v1/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${RELAY_TOKEN}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`relay ${res.status}`);
    return (await res.json()) as TriageResponse;
  } finally {
    clearTimeout(timer);
  }
}

/** What the model needs to know about existing applications to match updates to them. */
function knownApplications(d: JobsData): KnownApplication[] {
  return d.applications
    .filter((a) => !a.archived)
    .map((a) => {
      const emails = d.emails.filter((e) => e.applicationId === a.id).sort((x, y) => x.date.localeCompare(y.date));
      const company = d.companies.find((c) => c.id === a.companyId);
      return {
        id: a.id,
        company: company?.name ?? 'Unknown',
        domain: company?.domain || undefined,
        role: a.role,
        stage: a.stage,
        threadIds: [...new Set(emails.map((e) => e.threadId).filter((t): t is string => Boolean(t)))],
        lastSubject: emails.at(-1)?.subject,
      };
    })
    .slice(-300);
}

/** Merge a relay result with the Gmail metadata into the shape `actions.ingest` takes. */
function toIncoming(m: MessageMeta, r: TriageResult, fallback: IncomingEmail | null): IncomingEmail | null {
  if (!r.isJob || !r.stage) return null;
  const from = parseFrom(header(m, 'From'));
  const domain = from.email.split('@')[1] ?? '';
  const company = r.company ?? fallback?.company;
  if (!company) return null;
  return {
    gmailId: m.id,
    threadId: m.threadId,
    date: new Date(Number(m.internalDate)).toISOString(),
    from: from.name,
    fromEmail: from.email,
    subject: header(m, 'Subject') || '(no subject)',
    snippet: m.snippet.replace(/\s+/g, ' ').trim(),
    unread: Boolean(m.labelIds?.includes('UNREAD')),
    stage: r.stage,
    category: r.category,
    company,
    domain: r.companyDomain ?? fallback?.domain ?? (domain && !/gmail|outlook|yahoo|icloud|hotmail/.test(domain) ? domain : ''),
    role: r.role ?? fallback?.role,
    personal: Boolean(r.contact),
    messageId: header(m, 'Message-ID').replace(/^<|>$/g, '') || undefined,
    source: r.source,
    applicationId: r.applicationId,
    summary: r.summary,
    contact: r.contact,
    location: r.location,
    salary: r.salary,
    nextStep: r.nextStep,
    events: r.events,
    confidence: r.confidence,
  };
}

export interface TriageOutcome {
  incoming: IncomingEmail[];
  /** True when the relay answered for at least one batch. */
  usedAi: boolean;
  error?: string;
}

/**
 * Classify Gmail messages: AI when the relay is configured and enabled, keyword rules otherwise.
 * `onProgress(done, total)` reports emails read by the model.
 */
export async function triage(metas: MessageMeta[], d: JobsData, onProgress?: (done: number, total: number) => void): Promise<TriageOutcome> {
  const rulesOnly = (): TriageOutcome => ({ incoming: metas.map((m) => classify(m, d.rules)).filter((x) => x !== null), usedAi: false });
  if (!relayConfigured() || !d.settings.ai || metas.length === 0) return rulesOnly();

  const candidates = metas.filter((m) => mightBeJob(m, d.rules));
  const hints = new Map(candidates.map((m) => [m.id, classify(m, d.rules)]));
  onProgress?.(0, candidates.length);

  const incoming: IncomingEmail[] = [];
  let usedAi = false;
  let error: string | undefined;
  let done = 0;
  const ctx: Omit<TriageRequest, 'emails'> = {
    applications: knownApplications(d),
    corrections: d.rules.map((r) => ({ domain: r.domain, stage: r.stage })),
    userEmail: d.settings.account?.email,
    now: localIso(new Date()),
  };

  for (let i = 0; i < candidates.length; i += BATCH) {
    const chunk = candidates.slice(i, i + BATCH);
    // Full bodies only for this batch, so the worker never holds hundreds of emails at once.
    const fulls = await mapLimit(chunk, 4, (m) => gmail.getFull(m.id).catch(() => null));
    const emails: TriageEmail[] = chunk.map((m, j) => {
      const hint = hints.get(m.id);
      return {
        id: m.id,
        threadId: m.threadId,
        date: new Date(Number(m.internalDate)).toISOString(),
        from: header(m, 'From'),
        subject: header(m, 'Subject'),
        body: fulls[j] ? bodyForAi(fulls[j]!) : m.snippet,
        hint: hint ? { stage: hint.stage, company: hint.company, role: hint.role } : undefined,
      };
    });
    try {
      const res = await postTriage({ ...ctx, emails });
      usedAi = true;
      for (const m of chunk) {
        const r = res.results.find((x) => x.id === m.id);
        const item = r ? toIncoming(m, r, hints.get(m.id) ?? null) : hints.get(m.id);
        if (item) incoming.push(item);
      }
    } catch (e) {
      // Relay down or erroring: keep going with the rules for this batch.
      error = e instanceof Error ? e.message : String(e);
      for (const m of chunk) {
        const h = hints.get(m.id);
        if (h) incoming.push({ ...h, source: 'rules' });
      }
    }
    done += chunk.length;
    onProgress?.(done, candidates.length);
  }
  return { incoming, usedAi, error };
}

/** ISO string in the user's local timezone, e.g. 2026-12-03T09:00:00-05:00 (the model resolves "next Tuesday" with it). */
function localIso(d: Date) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const local = new Date(d.getTime() + off * 60_000).toISOString().slice(0, 19);
  return `${local}${sign}${pad(off / 60)}:${pad(off % 60)}`;
}
