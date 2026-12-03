/**
 * The single source of truth for jobs data.
 *
 * Persisted in chrome.storage.local, which every extension context can read: the popup,
 * the Gmail content script (sidebar, Jobs page, email card) and the background worker.
 * Writes from one context reach the others through storage.onChanged, so all UI stays in sync.
 * Outside an extension (plain web page tests) it falls back to in-memory data.
 */
import { useSyncExternalStore } from 'react';
import { sendToBackground } from './messages';
import { STAGES } from './stages';
import { createSeed } from './seed';
import { fmtAgo, fmtDay, fmtShortDate, fmtTime, iso, now, toDate } from './time';
import type { Application, CalendarEvent, Company, EmailReview, IncomingEmail, JobEmail, JobsData, Settings, StageKey } from './types';

/**
 * AI results below this confidence don't change anything on their own: the email is filed under
 * "Needs review" with the AI's suggestion, and the user confirms or corrects it.
 */
export const REVIEW_BELOW = 0.6;

const KEY = 'jobs.data.v1';

let data: JobsData | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const storage = () => {
  try {
    return typeof browser !== 'undefined' && browser?.storage?.local ? browser.storage : null;
  } catch {
    return null;
  }
};

let loadPromise: Promise<void> | null = null;

/** Older saved data may predate newer settings fields. */
const migrate = (d: JobsData): JobsData => ({ ...d, settings: { ...d.settings, applyLabels: d.settings.applyLabels ?? true, ai: d.settings.ai ?? true } });

function load(): Promise<void> {
  loadPromise ??= doLoad();
  return loadPromise;
}

async function doLoad() {
  const s = storage();
  if (!s) {
    data = createSeed();
  } else {
    const r = await s.local.get(KEY);
    data = migrate((r[KEY] as JobsData | undefined) ?? createSeed());
    if (!r[KEY]) await s.local.set({ [KEY]: data });
    s.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEY]?.newValue) {
        data = changes[KEY].newValue as JobsData;
        emit();
      }
    });
  }
  emit();
}

/** For non-React callers (background worker): resolves once data is loaded. */
export async function ensureLoaded(): Promise<JobsData> {
  await load();
  return data!;
}

function commit(next: JobsData) {
  data = next;
  emit();
  storage()?.local.set({ [KEY]: next }).catch(() => {});
}

function update(fn: (d: JobsData) => JobsData) {
  if (data) commit(fn(data));
}

/** Keep the Gmail label in step with a user decision (UI contexts only; the worker owns Gmail calls). */
function relabelInGmail(email: JobEmail | undefined, stage: StageKey | 'not-job') {
  if (email?.gmailId && typeof window !== 'undefined' && data?.settings.account) void sendToBackground({ type: 'relabel', gmailId: email.gmailId, stage }).catch(() => {});
}

const touch = (a: Application): Application => ({ ...a, updatedAt: iso(now()) });
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid('co');

/** React hook: returns null until the first load completes. */
export function useJobsData(): JobsData | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      void load();
      return () => listeners.delete(l);
    },
    () => data,
  );
}

/* ------------------------------------------------------------------ selectors */

export const PROGRESS: Record<StageKey, number> = { alert: 0, applied: 1, outreach: 1, assessment: 2, rejected: 2, interview: 3, offer: 4, onboarding: 5 };

export function companyOf(d: JobsData, app: Application): Company {
  return d.companies.find((c) => c.id === app.companyId) ?? { id: app.companyId, name: 'Unknown company', domain: '' };
}

export const activeApps = (d: JobsData) => d.applications.filter((a) => !a.archived && !a.pending);

/** Emails waiting for the user to confirm what the AI suggested, newest first. */
export const reviewQueue = (d: JobsData) =>
  d.emails.filter((e) => e.review && !e.archived).sort((a, b) => b.date.localeCompare(a.date));

export const emailsOf = (d: JobsData, appId: string) =>
  d.emails.filter((e) => e.applicationId === appId && !e.archived).sort((a, b) => b.date.localeCompare(a.date));

export const eventsOf = (d: JobsData, appId: string) => d.events.filter((e) => e.applicationId === appId).sort((a, b) => a.start.localeCompare(b.start));

export const proposedOf = (d: JobsData, appId: string) => eventsOf(d, appId).filter((e) => e.kind === 'proposed');

export function upcomingEventOf(d: JobsData, appId: string): CalendarEvent | undefined {
  const t = iso(now());
  return eventsOf(d, appId).find((e) => e.kind !== 'proposed' && e.end > t);
}

export function lastActivity(d: JobsData, app: Application) {
  const latest = emailsOf(d, app.id)[0]?.date ?? app.updatedAt;
  return fmtAgo(toDate(latest));
}

export interface NextStep {
  label: string;
  kind: 'pick' | 'event' | 'deadline' | 'reply';
  urgent: boolean;
}

/** A deadline that needs attention: within 3 days, or any open offer reply-by date. */
export function urgentDeadline(app: Application): boolean {
  if (!app.deadline || app.deadline <= iso(now())) return false;
  return app.stage === 'offer' || toDate(app.deadline).getTime() - now().getTime() < 3 * 86_400_000;
}

/** The single most useful next step, in priority order: pick a time → urgent deadline → next event → deadline → reply. */
export function nextStepOf(d: JobsData, app: Application): NextStep | undefined {
  if (proposedOf(d, app.id).length) return { label: 'Pick a time', kind: 'pick', urgent: true };
  const dl = app.deadline && app.deadline > iso(now()) ? toDate(app.deadline) : undefined;
  const deadlineStep = dl && { label: `${app.stage === 'offer' ? 'Reply by' : 'Due'} ${fmtShortDate(dl)}`, kind: 'deadline' as const, urgent: urgentDeadline(app) };
  if (deadlineStep?.urgent) return deadlineStep;
  const ev = upcomingEventOf(d, app.id);
  if (ev) {
    const s = toDate(ev.start);
    return { label: `${s.toLocaleDateString(undefined, { weekday: 'short' })}, ${fmtTime(s)}`, kind: 'event', urgent: false };
  }
  if (deadlineStep) return deadlineStep;
  if (app.stage === 'outreach') return { label: 'Reply', kind: 'reply', urgent: emailsOf(d, app.id).some((e) => e.unread) };
  return undefined;
}

export const needsAction = (d: JobsData, app: Application) => Boolean(nextStepOf(d, app)?.urgent);

export function stageCounts(d: JobsData): Record<StageKey, number> {
  const c = { applied: 0, assessment: 0, interview: 0, offer: 0, rejected: 0, onboarding: 0, outreach: 0, alert: 0 } as Record<StageKey, number>;
  for (const a of activeApps(d)) c[a.stage]++;
  return c;
}

/** Match an open Gmail thread to a tracked email (thread id first, then subject). */
/**
 * Match an open Gmail thread to a tracked email, most precise first:
 * Gmail's internal (API) thread id from the page → web thread id from the URL → subject.
 */
export function findEmailForThread(
  d: JobsData,
  { legacyThreadId, webThreadId, subject }: { legacyThreadId?: string; webThreadId?: string; subject?: string },
): JobEmail | undefined {
  const live = d.emails.filter((e) => !e.archived);
  const norm = (s: string) => s.toLowerCase().replace(/^((re|fwd?):\s*)+/g, '').trim();
  const inThread = (pred: (e: JobEmail) => boolean) => live.filter(pred).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    (legacyThreadId ? inThread((e) => e.threadId === legacyThreadId) : undefined) ??
    (webThreadId ? inThread((e) => e.webThreadId === webThreadId || e.threadId === webThreadId) : undefined) ??
    (subject ? inThread((e) => norm(e.subject) === norm(subject)) : undefined)
  );
}

export const describeEvent = (e: CalendarEvent) => `${fmtDay(toDate(e.start))} · ${fmtTime(toDate(e.start))}`;

/* ------------------------------------------------------------------ actions */

export interface NewApplication {
  company: string;
  role: string;
  location?: string;
  stage: StageKey;
  link?: string;
  contactName?: string;
  contactEmail?: string;
  notes?: string;
  /** When tracking an email opened in Gmail. */
  email?: { subject: string; from: string; fromEmail?: string; threadId?: string; webThreadId?: string; snippet?: string };
}

export const actions = {
  moveApplication(id: string, stage: StageKey) {
    update((d) => ({
      ...d,
      applications: d.applications.map((a) => (a.id === id && a.stage !== stage ? touch({ ...a, stage, history: [...a.history, { stage, at: iso(now()), by: 'you' }] }) : a)),
    }));
  },

  addApplication(input: NewApplication): string {
    const id = uid('a');
    update((d) => {
      const existing = d.companies.find((c) => c.name.toLowerCase() === input.company.trim().toLowerCase());
      const domain = input.contactEmail?.split('@')[1] ?? input.email?.fromEmail?.split('@')[1] ?? '';
      const company: Company = existing ?? { id: slug(input.company), name: input.company.trim(), domain };
      const at = iso(now());
      const app: Application = {
        id,
        companyId: company.id,
        role: input.role.trim(),
        location: input.location?.trim() || '—',
        stage: input.stage,
        history: [{ stage: input.stage, at, by: 'you' }],
        summary: input.notes?.trim() || undefined,
        link: input.link?.trim() || undefined,
        contact: input.contactEmail ? { name: input.contactName?.trim() || input.contactEmail, email: input.contactEmail.trim() } : undefined,
        createdAt: at,
        updatedAt: at,
      };
      const emails = input.email
        ? [
            ...d.emails,
            {
              id: uid('e'),
              applicationId: id,
              from: input.email.from,
              fromEmail: input.email.fromEmail,
              subject: input.email.subject,
              snippet: input.email.snippet ?? '',
              stage: input.stage,
              category: STAGES[input.stage].label,
              date: at,
              threadId: input.email.threadId,
              webThreadId: input.email.webThreadId,
            } satisfies JobEmail,
          ]
        : d.emails;
      return { ...d, companies: existing ? d.companies : [...d.companies, company], applications: [app, ...d.applications], emails };
    });
    return id;
  },

  updateApplication(id: string, patch: Partial<Application>) {
    update((d) => ({ ...d, applications: d.applications.map((a) => (a.id === id ? touch({ ...a, ...patch }) : a)) }));
  },

  toggleStar(id: string) {
    update((d) => ({ ...d, applications: d.applications.map((a) => (a.id === id ? { ...a, starred: !a.starred } : a)) }));
  },

  archiveApplication(id: string, archived = true) {
    update((d) => ({ ...d, applications: d.applications.map((a) => (a.id === id ? touch({ ...a, archived }) : a)) }));
  },

  deleteApplication(id: string) {
    update((d) => ({
      ...d,
      applications: d.applications.filter((a) => a.id !== id),
      emails: d.emails.filter((e) => e.applicationId !== id),
      events: d.events.filter((e) => e.applicationId !== id),
    }));
  },

  /** "Not right?" fix. Moves the application too when this is its most recent email. */
  reclassifyEmail(emailId: string, stage: StageKey | 'not-job', remember: boolean) {
    const target = data?.emails.find((e) => e.id === emailId);
    // An email under review: choosing a stage is the user's answer to the review.
    if (target?.review && stage !== 'not-job') return actions.confirmReview(emailId, stage, remember);
    // Keep the Gmail label in step with the fix (UI contexts only; the worker owns Gmail calls).
    relabelInGmail(target, stage);
    update((d) => {
      const email = d.emails.find((e) => e.id === emailId);
      if (!email) return d;
      const domain = email.fromEmail?.split('@')[1];
      const rules = remember && domain ? [...d.rules.filter((r) => r.domain !== domain), { domain, stage, createdAt: iso(now()) }] : d.rules;
      if (stage === 'not-job') {
        const emails = d.emails.filter((e) => e.id !== emailId);
        // An application that only existed because of this email goes with it.
        const app = d.applications.find((a) => a.id === email.applicationId);
        const orphan = app?.pending && !emails.some((e) => e.applicationId === app.id);
        return {
          ...d,
          rules,
          emails,
          applications: orphan ? d.applications.filter((a) => a.id !== app!.id) : d.applications,
          events: orphan ? d.events.filter((ev) => ev.applicationId !== app!.id) : d.events,
        };
      }
      const latest = emailsOf(d, email.applicationId)[0]?.id === emailId;
      return {
        ...d,
        rules,
        emails: d.emails.map((e) => (e.id === emailId ? { ...e, stage, category: STAGES[stage].label, source: 'you' as const } : e)),
        applications: latest
          ? d.applications.map((a) =>
              a.id === email.applicationId && a.stage !== stage ? touch({ ...a, stage, history: [...a.history, { stage, at: iso(now()), by: 'you', emailId }] }) : a,
            )
          : d.applications,
      };
    });
  },

  /**
   * Answer a review: apply the AI's suggestion (or the stage the user picked instead).
   * Confirms a pending application, moves the stage if this is its newest email, adds the
   * summary / deadline / dates the AI found, and labels the email in Gmail.
   */
  confirmReview(emailId: string, stage?: StageKey, remember = false) {
    const target = data?.emails.find((e) => e.id === emailId);
    const review = target?.review;
    if (!target || !review) return;
    const chosen = stage ?? review.stage;
    relabelInGmail(target, chosen);
    update((d) => {
      const email = d.emails.find((e) => e.id === emailId);
      const app = email && d.applications.find((a) => a.id === email.applicationId);
      if (!email || !app) return d;
      const domain = email.fromEmail?.split('@')[1];
      const rules = remember && domain ? [...d.rules.filter((r) => r.domain !== domain), { domain, stage: chosen, createdAt: iso(now()) }] : d.rules;
      const agreed = chosen === review.stage;
      const step = { stage: chosen, at: email.date, by: 'you' as const, emailId };
      const isNewest = emailsOf(d, app.id)[0]?.id === emailId;
      const deadline = agreed ? (review.nextStep?.due ?? review.events?.find((e) => e.kind === 'deadline')?.start) : undefined;

      let next: Application = app;
      if (app.pending) {
        next = { ...app, pending: false, stage: chosen, history: [step], summary: (agreed && review.summary) || app.summary };
      } else if (isNewest) {
        next = {
          ...app,
          stage: chosen,
          history: app.stage !== chosen ? [...app.history, step] : app.history,
          summary: (agreed && review.summary) || app.summary,
          deadline: deadline ?? app.deadline,
          deadlineLabel: deadline ? review.nextStep?.label : app.deadlineLabel,
        };
      }
      const events = [...d.events];
      if (agreed) {
        for (const ev of review.events ?? []) {
          if (events.some((x) => x.applicationId === app.id && x.start === ev.start)) continue;
          const end = ev.end ?? new Date(new Date(ev.start).getTime() + (ev.kind === 'deadline' ? 0 : 45 * 60_000)).toISOString();
          events.push({ id: uid('ev'), applicationId: app.id, title: ev.title, start: ev.start, end, kind: ev.kind, stage: chosen, meetUrl: ev.meetUrl });
        }
      }
      return {
        ...d,
        rules,
        events,
        applications: d.applications.map((a) => (a.id === app.id ? touch(next) : a)),
        emails: d.emails.map((e) =>
          e.id === emailId ? { ...e, stage: chosen, category: agreed ? e.category : STAGES[chosen].label, source: 'you' as const, review: undefined } : e,
        ),
      };
    });
  },

  archiveEmail(emailId: string) {
    update((d) => ({ ...d, emails: d.emails.map((e) => (e.id === emailId ? { ...e, archived: true } : e)) }));
  },

  markEmailRead(emailId: string) {
    update((d) => ({ ...d, emails: d.emails.map((e) => (e.id === emailId ? { ...e, unread: false } : e)) }));
  },

  /** Remember the Gmail web thread id (from the URL) the first time the user opens the email. */
  setWebThread(emailId: string, webThreadId: string) {
    update((d) => ({ ...d, emails: d.emails.map((e) => (e.id === emailId && e.webThreadId !== webThreadId ? { ...e, webThreadId } : e)) }));
  },

  /** Confirm a proposed slot: it becomes an interview, the other proposals for that application go away. */
  pickSlot(eventId: string) {
    update((d) => {
      const ev = d.events.find((e) => e.id === eventId);
      if (!ev) return d;
      return {
        ...d,
        events: d.events
          .filter((e) => !(e.applicationId === ev.applicationId && e.kind === 'proposed' && e.id !== eventId))
          .map((e) => (e.id === eventId ? { ...e, kind: 'interview' as const, meetUrl: e.meetUrl ?? 'https://meet.google.com/' } : e)),
        applications: d.applications.map((a) => (a.id === ev.applicationId ? touch({ ...a, summary: `${ev.title} booked for ${describeEvent(ev)}.` }) : a)),
      };
    });
  },

  setSettings(patch: Partial<Settings>) {
    update((d) => ({ ...d, settings: { ...d.settings, ...patch, notify: { ...d.settings.notify, ...patch.notify } } }));
  },

  resetDemo() {
    const seed = createSeed();
    commit({ ...seed, settings: data ? { ...seed.settings, onboarded: data.settings.onboarded } : seed.settings });
  },

  /** First Gmail connection: drop demo data, keep preferences, remember the account. */
  startFresh(email: string) {
    const prev = data?.settings;
    commit({
      version: 1,
      companies: [],
      applications: [],
      emails: [],
      events: [],
      rules: data?.rules ?? [],
      settings: { notify: prev?.notify ?? {}, applyLabels: prev?.applyLabels ?? true, ai: prev?.ai ?? true, onboarded: false, account: { email } },
    });
  },

  disconnectAccount() {
    update((d) => ({ ...d, settings: { ...d.settings, account: undefined } }));
  },

  /**
   * Merge classified Gmail messages. Matching order: same Gmail thread → same company + role →
   * the company's only/most recent application → new application. A newer email can move the
   * application's stage; older emails never move it backwards. Returns the emails actually added.
   */
  ingest(items: IncomingEmail[]): JobEmail[] {
    const added: JobEmail[] = [];
    update((d0) => {
      const d: JobsData = { ...d0, companies: [...d0.companies], applications: [...d0.applications], emails: [...d0.emails], events: [...d0.events] };
      const seen = new Set(d.emails.map((e) => e.gmailId).filter(Boolean));
      for (const item of [...items].sort((a, b) => a.date.localeCompare(b.date))) {
        if (seen.has(item.gmailId)) continue;
        seen.add(item.gmailId);

        const matched = item.applicationId ? d.applications.find((a) => a.id === item.applicationId) : undefined;
        let company =
          (matched && d.companies.find((c) => c.id === matched.companyId)) ??
          d.companies.find((c) => (item.domain && c.domain === item.domain) || c.name.toLowerCase() === item.company.toLowerCase());
        if (!company) {
          company = { id: d.companies.some((c) => c.id === slug(item.company)) ? uid('co') : slug(item.company), name: item.company, domain: item.domain };
          d.companies.push(company);
        }

        const byThread = d.emails.find((e) => e.threadId === item.threadId)?.applicationId;
        const companyApps = d.applications.filter((a) => a.companyId === company.id && !a.archived);
        let app =
          d.applications.find((a) => a.id === byThread) ??
          (item.applicationId ? d.applications.find((a) => a.id === item.applicationId && !a.archived) : undefined) ??
          (item.role ? companyApps.find((a) => a.role.toLowerCase() === item.role!.toLowerCase()) : undefined) ??
          (!item.role || companyApps.some((a) => a.role === 'Role not detected') ? [...companyApps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] : undefined);

        const emailId = uid('e');
        const by = item.source ?? 'rules';
        // An unsure AI answer is filed for review: it doesn't move a stage or open a visible application.
        const unsure = by === 'ai' && (item.confidence ?? 1) < REVIEW_BELOW;
        const step = { stage: item.stage, at: item.date, by, confidence: by === 'ai' ? item.confidence : undefined, emailId };
        const contact = item.contact ?? (item.personal ? { name: item.from, email: item.fromEmail } : undefined);
        const deadline = item.nextStep?.due ?? item.events?.find((e) => e.kind === 'deadline')?.start;
        if (!app) {
          app = {
            id: uid('a'),
            companyId: company.id,
            role: item.role ?? 'Role not detected',
            location: item.location ?? '—',
            stage: item.stage,
            history: [step],
            pending: unsure || undefined,
            summary: item.summary ?? item.snippet.slice(0, 160),
            contact,
            salary: item.salary,
            deadline,
            deadlineLabel: deadline ? item.nextStep?.label : undefined,
            createdAt: item.date,
            updatedAt: item.date,
          };
          d.applications.push(app);
        } else if (unsure) {
          // Attach the email, change nothing else until the user confirms.
        } else {
          const latest = d.emails.filter((e) => e.applicationId === app!.id).reduce((m, e) => (e.date > m ? e.date : m), '');
          const isNewest = item.date >= latest;
          const role = app.role === 'Role not detected' && item.role ? item.role : app.role;
          const moved = isNewest && app.stage !== item.stage;
          const next: Application = {
            ...app,
            // A confident email confirms an application that started from an unsure one.
            pending: undefined,
            role,
            location: app.location === '—' && item.location ? item.location : app.location,
            salary: app.salary ?? item.salary,
            stage: moved ? item.stage : app.stage,
            history: moved ? [...app.history, step] : app.history,
            summary: isNewest ? (item.summary ?? item.snippet.slice(0, 160)) : app.summary,
            // A newer real person (e.g. recruiter hands over to the hiring manager) replaces the contact.
            contact: isNewest && item.contact ? item.contact : (app.contact ?? contact),
            deadline: isNewest && deadline ? deadline : app.deadline,
            deadlineLabel: isNewest && deadline ? item.nextStep?.label : app.deadlineLabel,
            updatedAt: isNewest ? item.date : app.updatedAt,
          };
          d.applications = d.applications.map((a) => (a.id === next.id ? next : a));
          app = next;
        }

        const review: EmailReview | undefined = unsure
          ? { stage: item.stage, confidence: item.confidence ?? 0, summary: item.summary, nextStep: item.nextStep, events: item.events }
          : undefined;
        const email: JobEmail = {
          id: emailId,
          applicationId: app.id,
          from: item.from,
          fromEmail: item.fromEmail,
          subject: item.subject,
          snippet: item.snippet,
          stage: item.stage,
          category: item.category,
          date: item.date,
          unread: item.unread,
          threadId: item.threadId,
          gmailId: item.gmailId,
          messageId: item.messageId,
          source: by,
          confidence: item.confidence,
          review,
        };
        d.emails.push(email);
        added.push(email);

        // Dated items the model found: interviews, deadlines, proposed slots (deduped by app + start).
        for (const ev of unsure ? [] : (item.events ?? [])) {
          if (d.events.some((x) => x.applicationId === app!.id && x.start === ev.start)) continue;
          const end = ev.end ?? new Date(new Date(ev.start).getTime() + (ev.kind === 'deadline' ? 0 : 45 * 60_000)).toISOString();
          d.events = [...d.events, { id: uid('ev'), applicationId: app.id, title: ev.title, start: ev.start, end, kind: ev.kind, stage: item.stage, meetUrl: ev.meetUrl }];
        }
      }
      return d;
    });
    return added;
  },
};

