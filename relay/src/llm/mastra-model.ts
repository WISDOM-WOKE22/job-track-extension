/**
 * Any non-Claude model through a Mastra Agent: Grok, Kimi, DeepSeek, Qwen, GLM, OpenAI, Gemini,
 * OpenRouter (router id "provider/model") or a Bedrock model object. Same prompt, same schema.
 */
import { Agent } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';
import { ExtractionSchema } from '../schemas.ts';
import { SYSTEM_PROMPT, userMessage } from './prompt.ts';
import { ZERO, errorText, type Extractor } from './types.ts';

export function mastraExtractor({
  model,
  jsonPromptInjection,
}: {
  model: MastraModelConfig;
  /**
   * true: describe the JSON shape in the prompt and parse the text (works everywhere).
   * false: use the provider's native JSON-schema response format (stricter, not supported by all).
   */
  jsonPromptInjection: boolean;
}): Extractor {
  const agent = new Agent({ id: 'email-triage', name: 'Email triage', instructions: SYSTEM_PROMPT, model });
  return async (email, ctx) => {
    try {
      const res = await agent.generate(userMessage(email, ctx), {
        structuredOutput: { schema: ExtractionSchema, jsonPromptInjection },
        modelSettings: { maxOutputTokens: 4000 },
      });
      const u = res.totalUsage;
      const usage = { inputTokens: u?.inputTokens ?? 0, outputTokens: u?.outputTokens ?? 0, cacheReadTokens: u?.cachedInputTokens ?? 0 };
      const parsed = ExtractionSchema.safeParse(res.object);
      return parsed.success ? { ok: true, extraction: parsed.data, usage } : { ok: false, error: 'unparseable output', usage };
    } catch (e) {
      return { ok: false, error: errorText(e), usage: ZERO };
    }
  };
}
