/**
 * Pick the model backend from JOBS_MODEL. One id, or a comma-separated chain tried in order
 * (the next model gets the email if the previous one errors), e.g.
 *
 *   claude-opus-5-5                         Anthropic API (default)        ANTHROPIC_API_KEY
 *   bedrock/anthropic.claude-opus-5-5       Claude on Amazon Bedrock       AWS credentials + AWS_REGION
 *   bedrock/amazon.nova-pro-v1:0            any other Bedrock model        AWS credentials + AWS_REGION
 *   xai/grok-4.5                            xAI Grok                       XAI_API_KEY
 *   moonshotai/kimi-k3                      Moonshot Kimi (moonshotai-cn for China)   MOONSHOT_API_KEY
 *   deepseek/deepseek-v4-pro                DeepSeek                       DEEPSEEK_API_KEY
 *   alibaba/qwen-max                        Qwen via DashScope (alibaba-cn for China) DASHSCOPE_API_KEY
 *   zai/glm-4.7                             Zhipu GLM (zhipuai for China)  ZHIPU_API_KEY
 *   openai/…, google/…, groq/…, openrouter/<vendor>/<model>   …and every other Mastra router provider
 *
 *   JOBS_MODEL=xai/grok-4.5,claude-opus-5-5   → Grok first, Claude if Grok fails
 */
import Anthropic from '@anthropic-ai/sdk';
import { AnthropicBedrockMantle } from '@anthropic-ai/bedrock-sdk';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { claudeExtractor } from './claude.ts';
import { mastraExtractor } from './mastra-model.ts';
import type { Extractor } from './types.ts';

export const DEFAULT_MODEL = 'claude-opus-5-5';

/** API-key env var per router provider (Bedrock uses the AWS credential chain instead). */
const KEY_ENV: Record<string, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  xai: 'XAI_API_KEY',
  moonshotai: 'MOONSHOT_API_KEY',
  'moonshotai-cn': 'MOONSHOT_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  alibaba: 'DASHSCOPE_API_KEY',
  'alibaba-cn': 'DASHSCOPE_API_KEY',
  zai: 'ZHIPU_API_KEY',
  zhipuai: 'ZHIPU_API_KEY',
  openai: 'OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  groq: 'GROQ_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
};

/** Providers whose APIs reliably honour a JSON-schema response format; the rest get the schema in the prompt. */
const NATIVE_JSON = new Set(['openai', 'google', 'xai', 'anthropic']);

export interface ModelBackend {
  /** As written in JOBS_MODEL. */
  id: string;
  provider: string;
  extract: Extractor;
  /** Missing configuration, if any (the backend still exists; calls will fail and fall back to rules). */
  missing?: string;
}

function backend(spec: string): ModelBackend {
  const id = spec.trim();
  const slash = id.indexOf('/');
  const provider = slash < 0 ? 'anthropic' : id.slice(0, slash);
  const model = slash < 0 ? id : id.slice(slash + 1);

  // Claude on the Anthropic API: native SDK (prompt caching, effort, refusal fallback).
  if (provider === 'anthropic') {
    return {
      id,
      provider,
      extract: claudeExtractor({ client: new Anthropic(), model, fallbacks: true }),
      missing: process.env.ANTHROPIC_API_KEY ? undefined : 'ANTHROPIC_API_KEY',
    };
  }

  if (provider === 'bedrock') {
    const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION;
    const missing = region ? undefined : 'AWS_REGION';
    // Claude on Bedrock: Anthropic's Bedrock client, same request shape (no server-side fallback there).
    if (/(^|\.)anthropic\.claude/.test(model)) {
      return { id, provider, missing, extract: claudeExtractor({ client: new AnthropicBedrockMantle({ awsRegion: region ?? 'us-east-1' }), model, fallbacks: false }) };
    }
    // Every other Bedrock model (Nova, Llama, DeepSeek, Kimi, Qwen, Mistral… on Bedrock).
    const bedrock = createAmazonBedrock({ region: region ?? 'us-east-1', credentialProvider: fromNodeProviderChain() });
    return { id, provider, missing, extract: mastraExtractor({ model: bedrock(model), jsonPromptInjection: jsonMode(provider) }) };
  }

  const keyEnv = KEY_ENV[provider];
  return {
    id,
    provider,
    missing: keyEnv && !process.env[keyEnv] ? keyEnv : undefined,
    extract: mastraExtractor({ model: id as never, jsonPromptInjection: jsonMode(provider) }),
  };
}

function jsonMode(provider: string): boolean {
  const forced = process.env.JOBS_JSON_MODE?.trim();
  if (forced === 'prompt') return true;
  if (forced === 'native') return false;
  return !NATIVE_JSON.has(provider);
}

/** Try each backend in order; the first success wins. Errors from all of them are reported together. */
function chain(backends: ModelBackend[]): Extractor {
  return async (email, ctx) => {
    const errors: string[] = [];
    const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
    for (const b of backends) {
      if (b.missing) {
        errors.push(`${b.id}: ${b.missing} not set`);
        continue;
      }
      const out = await b.extract(email, ctx);
      usage.inputTokens += out.usage.inputTokens;
      usage.outputTokens += out.usage.outputTokens;
      usage.cacheReadTokens += out.usage.cacheReadTokens;
      if (out.ok) return { ...out, usage };
      errors.push(`${b.id}: ${out.error}`);
    }
    return { ok: false, error: errors.join(' · '), usage };
  };
}

export function resolveModels(spec = process.env.JOBS_MODEL || DEFAULT_MODEL) {
  const backends = spec.split(',').map((s) => s.trim()).filter(Boolean).map(backend);
  return {
    label: backends.map((b) => b.id).join(' → '),
    backends,
    /** At least one backend has its credentials configured. */
    ready: backends.some((b) => !b.missing),
    extract: chain(backends),
  };
}
