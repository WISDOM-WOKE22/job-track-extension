/**
 * Triage pipeline as a Mastra workflow:
 *
 *   gate ──► foreach(analyze, concurrency 4) ──► collect
 *
 *   gate     deterministic: drop user-muted senders, job-alert digests and mail with no job signal
 *            (no model call, no cost).
 *   analyze  model structured extraction (JOBS_MODEL) for the rest, then validation + matching to an existing
 *            application. A failed call falls back to the extension's rule-based hint.
 *   collect  results in request order + token usage.
 */
import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';
import type { TriageEmail, TriageRequest, TriageResponse, TriageResult } from '../../../src/shared/ai-contract.ts';
import type { Extractor, Usage } from '../llm/types.ts';
import { TriageRequestSchema } from '../schemas.ts';
import { fromHint, gate, toResult } from './rules.ts';

type Ctx = Omit<TriageRequest, 'emails'>;
type Item = { email: TriageEmail; ctx: Ctx; skip?: TriageResult };
type Analyzed = { result: TriageResult; usage: Usage; called: boolean };

// Pass-through schemas: the request is validated once at the edge (TriageRequestSchema).
const ItemSchema = z.custom<Item>();
const AnalyzedSchema = z.custom<Analyzed>();
const ResponseSchema = z.custom<TriageResponse>();

const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

export function createTriageWorkflow(extract: Extractor, modelLabel = 'test') {
  const gateStep = createStep({
    id: 'gate',
    inputSchema: TriageRequestSchema,
    outputSchema: z.array(ItemSchema),
    execute: async ({ inputData }) => {
      const { emails, ...ctx } = inputData;
      return emails.map((email): Item => {
        const g = gate(email, ctx);
        return g.send ? { email, ctx } : { email, ctx, skip: g.result };
      });
    },
  });

  const analyzeStep = createStep({
    id: 'analyze',
    inputSchema: ItemSchema,
    outputSchema: AnalyzedSchema,
    execute: async ({ inputData: { email, ctx, skip } }): Promise<Analyzed> => {
      if (skip) return { result: skip, usage: NO_USAGE, called: false };
      const out = await extract(email, ctx);
      return {
        result: out.ok ? toResult(email, out.extraction, ctx.applications) : fromHint(email, out.error),
        usage: out.usage,
        called: true,
      };
    },
  });

  const collectStep = createStep({
    id: 'collect',
    inputSchema: z.array(AnalyzedSchema),
    outputSchema: ResponseSchema,
    execute: async ({ inputData }): Promise<TriageResponse> => ({
      results: inputData.map((a) => a.result),
      model: modelLabel,
      usage: inputData.reduce(
        (u, a) => ({
          inputTokens: u.inputTokens + a.usage.inputTokens,
          outputTokens: u.outputTokens + a.usage.outputTokens,
          cacheReadTokens: u.cacheReadTokens + a.usage.cacheReadTokens,
          calls: u.calls + (a.called ? 1 : 0),
        }),
        { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, calls: 0 },
      ),
    }),
  });

  return createWorkflow({ id: 'triage-emails', inputSchema: TriageRequestSchema, outputSchema: ResponseSchema })
    .then(gateStep)
    .foreach(analyzeStep, { concurrency: 4 })
    .then(collectStep)
    .commit();
}

/** Run the workflow once and return its output (throws if the run didn't succeed). */
export async function runTriage(workflow: ReturnType<typeof createTriageWorkflow>, input: TriageRequest): Promise<TriageResponse> {
  const run = await workflow.createRun();
  const res = await run.start({ inputData: input });
  if (res.status !== 'success') throw new Error(`triage workflow ${res.status}${'error' in res && res.error ? `: ${String(res.error)}` : ''}`);
  return res.result;
}
