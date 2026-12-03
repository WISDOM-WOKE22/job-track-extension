/**
 * Contract between the extension and the relay's AI triage endpoint (POST /v1/triage).
 * Plain types only (no runtime deps) so both sides import the same file:
 *   extension → '@/shared/ai-contract', relay → '../../src/shared/ai-contract'.
 * The relay validates requests and model output against zod schemas that `satisfies` these types.
 */
import type { StageKey } from './types';

/** Stages the AI may assign ('alert' digests are reported as kind: 'job_alert' instead). */
export type AiStage = Exclude<StageKey, 'alert'>;

export type EmailKind = 'application_update' | 'recruiter_outreach' | 'job_alert' | 'not_job';

export interface TriageEmail {
  /** Gmail message id; results are keyed by it. */
  id: string;
  threadId: string;
  date: string;
  /** Raw From header, e.g. `Dana Okafor <dana@northwind.io>`. */
  from: string;
  to?: string;
  subject: string;
  /** Plain-text body (HTML already converted), trimmed by the extension. */
  body: string;
  /** What the rule-based classifier thought; a weak prior and the fallback if AI fails. */
  hint?: { stage: StageKey; company?: string; role?: string };
}

/** Compact view of an existing application, so the model can match updates to it. */
export interface KnownApplication {
  id: string;
  company: string;
  domain?: string;
  role: string;
  stage: StageKey;
  threadIds: string[];
  lastSubject?: string;
}

export interface TriageRequest {
  emails: TriageEmail[];
  applications: KnownApplication[];
  /** The user's own "Not right?" fixes, per sender domain. */
  corrections: { domain: string; stage: StageKey | 'not-job' }[];
  /** The mailbox owner, so the model knows which side of the conversation they're on. */
  userEmail?: string;
  /** "Now" in the user's timezone (ISO with offset), for resolving "next Tuesday". */
  now: string;
}

export interface TriageEvent {
  kind: 'interview' | 'deadline' | 'proposed';
  title: string;
  start: string;
  end?: string;
  meetUrl?: string;
}

export interface TriageResult {
  id: string;
  isJob: boolean;
  kind: EmailKind;
  stage?: AiStage;
  /** Short chip label: "Final round", "Offer letter", "Take-home"… */
  category: string;
  company?: string;
  companyDomain?: string;
  role?: string;
  location?: string;
  salary?: string;
  /** Existing application this email belongs to, when one matches. */
  applicationId?: string;
  contact?: { name: string; email: string; title?: string };
  /** One line on where things stand after this email. */
  summary?: string;
  nextStep?: { label: string; due?: string };
  events: TriageEvent[];
  /** 0…1. */
  confidence: number;
  /** 'ai' = model decided; 'rules' = skipped or failed, the hint was used. */
  source: 'ai' | 'rules';
  error?: string;
}

export interface TriageResponse {
  results: TriageResult[];
  model: string;
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; calls: number };
}
