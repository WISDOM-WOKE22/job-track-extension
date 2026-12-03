/**
 * Claude via the official Anthropic SDK: one structured-output call per email.
 * Used for the Anthropic API and for Claude on Amazon Bedrock (Mantle client).
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { ExtractionSchema } from '../schemas.ts';
import { SYSTEM_PROMPT, userMessage } from './prompt.ts';
import { ZERO, errorText, type Extractor, type Usage } from './types.ts';

/** Structural type covering both `Anthropic` and `AnthropicBedrockMantle` (same messages surface). */
type ClaudeClient = { beta: Pick<Anthropic['beta'], 'messages'> };

export function claudeExtractor({
  client,
  model,
  fallbacks,
}: {
  client: ClaudeClient;
  model: string;
  /** Server-side refusal fallback; only on the Anthropic API (not Bedrock). */
  fallbacks: boolean;
}): Extractor {
  return async (email, ctx) => {
    try {
      const res = await client.beta.messages.parse({
        model,
        max_tokens: 8000,
        // Classification is a routine task: low effort keeps latency and cost down.
        output_config: { effort: 'low', format: betaZodOutputFormat(ExtractionSchema) },
        ...(fallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
        system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: userMessage(email, ctx) }],
      });
      const usage: Usage = {
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
        cacheReadTokens: res.usage.cache_read_input_tokens ?? 0,
      };
      if (res.stop_reason === 'refusal') return { ok: false, error: 'model declined', usage };
      if (res.stop_reason === 'max_tokens') return { ok: false, error: 'output cut off', usage };
      if (!res.parsed_output) return { ok: false, error: 'unparseable output', usage };
      return { ok: true, extraction: res.parsed_output, usage };
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: 'invalid credentials for Claude', usage: ZERO };
      if (e instanceof Anthropic.RateLimitError) return { ok: false, error: 'rate limited', usage: ZERO };
      if (e instanceof Anthropic.APIError) return { ok: false, error: `Claude API ${e.status ?? ''}: ${e.message}`.trim(), usage: ZERO };
      return { ok: false, error: errorText(e), usage: ZERO };
    }
  };
}
