/** Runtime validation for the triage contract, plus the schema the model must answer in. */
import { z } from 'zod';
import type { TriageRequest } from '../../src/shared/ai-contract.ts';

const STAGE_KEYS = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'onboarding', 'outreach', 'alert'] as const;
export const AI_STAGES = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'onboarding', 'outreach'] as const;

/* ---------------------------------------------------------------- request (from the extension) */

export const TriageRequestSchema = z.object({
  emails: z
    .array(
      z.object({
        id: z.string().min(1),
        threadId: z.string(),
        date: z.string(),
        from: z.string(),
        to: z.string().optional(),
        subject: z.string(),
        body: z.string().max(20_000),
        hint: z.object({ stage: z.enum(STAGE_KEYS), company: z.string().optional(), role: z.string().optional() }).optional(),
      }),
    )
    .min(1)
    .max(25),
  applications: z
    .array(
      z.object({
        id: z.string(),
        company: z.string(),
        domain: z.string().optional(),
        role: z.string(),
        stage: z.enum(STAGE_KEYS),
        threadIds: z.array(z.string()),
        lastSubject: z.string().optional(),
      }),
    )
    .max(300),
  corrections: z.array(z.object({ domain: z.string(), stage: z.enum([...STAGE_KEYS, 'not-job']) })).max(200),
  userEmail: z.string().optional(),
  now: z.string(),
}) satisfies z.ZodType<TriageRequest>;

/* ---------------------------------------------------------------- model output (one email) */

/**
 * What Claude returns per email (structured outputs guarantee this shape).
 * snake_case + explicit nulls keep the schema strict-mode friendly; lengths are enforced after parsing.
 */
export const ExtractionSchema = z.object({
  kind: z.enum(['application_update', 'recruiter_outreach', 'job_alert', 'not_job']),
  stage: z.enum(AI_STAGES).nullable(),
  category: z.string(),
  company: z.string().nullable(),
  company_domain: z.string().nullable(),
  role: z.string().nullable(),
  location: z.string().nullable(),
  salary: z.string().nullable(),
  matches_application_id: z.string().nullable(),
  contact: z.object({ name: z.string(), email: z.string(), title: z.string().nullable() }).nullable(),
  summary: z.string(),
  next_step: z.object({ label: z.string(), due: z.string().nullable() }).nullable(),
  events: z.array(
    z.object({
      kind: z.enum(['interview', 'deadline', 'proposed']),
      title: z.string(),
      start: z.string(),
      end: z.string().nullable(),
      meet_url: z.string().nullable(),
    }),
  ),
  confidence: z.number(),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
