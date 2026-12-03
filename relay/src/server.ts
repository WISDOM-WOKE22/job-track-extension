/**
 * Jobs relay: the server half of Jobs for Gmail.
 *   GET  /health       liveness + which model is configured
 *   POST /v1/triage    classify up to 25 emails (see src/shared/ai-contract.ts)
 * Stateless by design: emails are processed in memory and never stored or logged.
 * Next on this server: Gmail Pub/Sub push (users.watch) → tell the extension to sync.
 */
import { timingSafeEqual } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { resolveModels } from './llm/providers.ts';
import { createTriageWorkflow, runTriage } from './pipeline/triage-workflow.ts';
import { TriageRequestSchema } from './schemas.ts';

const TOKEN = process.env.RELAY_TOKEN ?? '';
if (!TOKEN || TOKEN === 'change-me') throw new Error('Set RELAY_TOKEN in relay/.env (any long random string; same value as WXT_RELAY_TOKEN in the extension .env).');
const models = resolveModels();
for (const b of models.backends) if (b.missing) console.warn(`[relay] ${b.id}: ${b.missing} is not set`);
if (!models.ready) console.warn('[relay] no model is configured: every email will fall back to rules.');

const workflow = createTriageWorkflow(models.extract, models.label);

const authorized = (header: string | undefined) => {
  const given = Buffer.from(header?.replace(/^Bearer\s+/i, '') ?? '');
  const want = Buffer.from(TOKEN);
  return given.length === want.length && timingSafeEqual(given, want);
};

export const app = new Hono();

app.get('/health', (c) =>
  c.json({ ok: true, model: models.label, ai: models.ready, models: models.backends.map((b) => ({ id: b.id, provider: b.provider, ready: !b.missing, missing: b.missing })) }),
);

app.post('/v1/triage', async (c) => {
  if (!authorized(c.req.header('authorization'))) return c.json({ error: 'unauthorized' }, 401);
  const parsed = TriageRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
  const started = Date.now();
  try {
    const out = await runTriage(workflow, parsed.data);
    // Counts only: never log email content.
    console.log(`[relay] triage ${parsed.data.emails.length} emails · ${out.usage.calls} model calls · ${out.usage.inputTokens}+${out.usage.outputTokens} tok · ${Date.now() - started}ms`);
    return c.json(out);
  } catch (e) {
    console.error('[relay] triage failed', e instanceof Error ? e.message : e);
    return c.json({ error: 'triage failed' }, 500);
  }
});

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`[relay] listening on http://localhost:${port} · model ${models.label}`));
