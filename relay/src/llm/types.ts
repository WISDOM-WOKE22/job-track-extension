/** What every model backend implements: one email in, one validated Extraction out. */
import type { TriageEmail, TriageRequest } from '../../../src/shared/ai-contract.ts';
import type { Extraction } from '../schemas.ts';

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
}

export type ExtractOutcome = { ok: true; extraction: Extraction; usage: Usage } | { ok: false; error: string; usage: Usage };

/** Anything that turns one email into an Extraction: Claude, Grok, Kimi, a Bedrock model, or a fake in tests. */
export type Extractor = (email: TriageEmail, ctx: Omit<TriageRequest, 'emails'>) => Promise<ExtractOutcome>;

export const ZERO: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);
