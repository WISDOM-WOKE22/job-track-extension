/** Deterministic parts of the pipeline: cheap pre-filter before the model, and post-validation after it. */
import type { AiStage, KnownApplication, TriageEmail, TriageEvent, TriageRequest, TriageResult } from '../../../src/shared/ai-contract.ts';
import type { Extraction } from '../schemas.ts';

const ALERT_SENDERS = /^(jobs-noreply|jobalerts-noreply|jobs-listings)@linkedin\.com$|@(indeed|glassdoor|ziprecruiter|monster)\.com$/i;
const ATS = /(greenhouse|lever|ashbyhq|myworkday|workday|smartrecruiters|icims|workable|jobvite|bamboohr|recruitee|teamtailor|personio|successfactors|taleo|breezy|jazzhr|rippling|gem|wellfound|otta)\.(io|co|com|de|net|hr)$/i;
const SIGNALS =
  /\b(application|applied|applying|candidate|candidacy|interview|recruit\w*|hiring|position|role|offer|assessment|take[- ]home|coding (challenge|test)|onboarding|start date|resume|cv|opportunit\w+|talent|job)\b/i;

const senderAddress = (from: string) => (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();

export type Gate = { send: true } | { send: false; result: TriageResult };

/** Decide whether an email is worth a model call. Only drops obvious non-jobs and user-muted senders. */
export function gate(email: TriageEmail, req: Pick<TriageRequest, 'corrections'>): Gate {
  const addr = senderAddress(email.from);
  const domain = addr.split('@')[1] ?? '';
  const base = { id: email.id, events: [], source: 'rules' as const };
  const muted = req.corrections.find((c) => c.stage === 'not-job' && (domain === c.domain || domain.endsWith(`.${c.domain}`)));
  if (muted) return { send: false, result: { ...base, isJob: false, kind: 'not_job', category: 'Not a job email', confidence: 1 } };
  if (ALERT_SENDERS.test(addr)) return { send: false, result: { ...base, isJob: false, kind: 'job_alert', category: 'Job alert', confidence: 0.95 } };
  if (!ATS.test(domain) && !SIGNALS.test(`${email.subject} ${email.body.slice(0, 4000)}`)) {
    return { send: false, result: { ...base, isJob: false, kind: 'not_job', category: 'Not a job email', confidence: 0.9 } };
  }
  return { send: true };
}

/** When the model can't answer, fall back to the extension's keyword guess (or "not a job"). */
export function fromHint(email: TriageEmail, error: string): TriageResult {
  const h = email.hint;
  if (!h || h.stage === 'alert') return { id: email.id, isJob: false, kind: 'not_job', category: 'Unknown', events: [], confidence: 0, source: 'rules', error };
  return {
    id: email.id,
    isJob: true,
    kind: h.stage === 'outreach' ? 'recruiter_outreach' : 'application_update',
    stage: h.stage,
    category: 'Update',
    company: h.company,
    role: h.role,
    events: [],
    confidence: 0.4,
    source: 'rules',
    error,
  };
}

const clip = (s: string | null | undefined, n: number) => {
  const t = s?.replace(/\s+/g, ' ').trim();
  return t ? (t.length > n ? `${t.slice(0, n - 1)}…` : t) : undefined;
};
const isoOrUndef = (s: string | null | undefined) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : undefined);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Which existing application does this email belong to? Most reliable signal first:
 * same Gmail thread → the model's pick (only if it's a real id) → same company + role → same company when role unknown.
 */
export function resolveApplication(email: TriageEmail, x: Extraction, apps: KnownApplication[]): string | undefined {
  const byThread = apps.find((a) => a.threadIds.includes(email.threadId));
  if (byThread) return byThread.id;
  if (x.matches_application_id && apps.some((a) => a.id === x.matches_application_id)) return x.matches_application_id;
  if (!x.company) return undefined;
  const sameCompany = apps.filter((a) => norm(a.company) === norm(x.company!) || (x.company_domain && a.domain === x.company_domain));
  if (x.role) return sameCompany.find((a) => norm(a.role) === norm(x.role!))?.id;
  return sameCompany.length === 1 ? sameCompany[0]!.id : undefined;
}

/** Validate and normalize one model answer into the public result shape. */
export function toResult(email: TriageEmail, x: Extraction, apps: KnownApplication[]): TriageResult {
  const isJob = x.kind === 'application_update' || x.kind === 'recruiter_outreach';
  const stage: AiStage | undefined = isJob ? (x.kind === 'recruiter_outreach' ? 'outreach' : (x.stage ?? 'applied')) : undefined;
  const events: TriageEvent[] = x.events
    .flatMap((e): TriageEvent[] => {
      const start = isoOrUndef(e.start);
      if (!start) return []; // undated events are useless on a calendar
      return [{ kind: e.kind, title: clip(e.title, 80) ?? 'Event', start, end: isoOrUndef(e.end), meetUrl: e.meet_url?.startsWith('https://') ? e.meet_url : undefined }];
    })
    .slice(0, 6);
  const contactOk = x.contact && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.contact.email) && !/no-?reply|notifications?@/i.test(x.contact.email);
  return {
    id: email.id,
    isJob,
    kind: x.kind,
    stage,
    category: clip(x.category, 24) ?? (isJob ? 'Update' : 'Not a job email'),
    company: clip(x.company, 60),
    companyDomain: x.company_domain?.toLowerCase().replace(/^www\./, '') || undefined,
    role: clip(x.role, 80),
    location: clip(x.location, 60),
    salary: clip(x.salary, 60),
    applicationId: isJob ? resolveApplication(email, x, apps) : undefined,
    contact: contactOk ? { name: clip(x.contact!.name, 60) ?? x.contact!.email, email: x.contact!.email.toLowerCase(), title: clip(x.contact!.title, 60) } : undefined,
    summary: clip(x.summary, 140),
    nextStep: x.next_step ? { label: clip(x.next_step.label, 40) ?? 'Follow up', due: isoOrUndef(x.next_step.due) } : undefined,
    events: isJob ? events : [],
    confidence: Math.max(0, Math.min(1, Number.isFinite(x.confidence) ? x.confidence : 0.5)),
    source: 'ai',
  };
}
