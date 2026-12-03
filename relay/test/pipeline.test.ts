/** Pipeline tests with a fake model: gating, validation, application matching, fallbacks. No API calls. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TriageEmail, TriageRequest } from '../../src/shared/ai-contract.ts';
import type { Extractor } from '../src/llm/types.ts';
import { createTriageWorkflow, runTriage } from '../src/pipeline/triage-workflow.ts';
import type { Extraction } from '../src/schemas.ts';

const base: Extraction = {
  kind: 'application_update', stage: 'interview', category: 'Final round', company: 'Northwind', company_domain: 'northwind.io',
  role: 'Senior Frontend Engineer', location: null, salary: null, matches_application_id: null,
  contact: { name: 'Dana Okafor', email: 'dana@northwind.io', title: 'Recruiter' },
  summary: 'Final round with the VP of Engineering; pick a slot.', next_step: { label: 'Pick an interview slot', due: null },
  events: [
    { kind: 'proposed', title: 'Final round', start: '2026-12-07T14:00:00-05:00', end: '2026-12-07T15:00:00-05:00', meet_url: null },
    { kind: 'proposed', title: 'Final round', start: 'sometime next week', end: null, meet_url: 'javascript:alert(1)' },
  ],
  confidence: 0.93,
};

const email = (id: string, over: Partial<TriageEmail> = {}): TriageEmail => ({
  id, threadId: `t-${id}`, date: '2026-12-03T10:00:00Z', from: 'Dana Okafor <dana@northwind.io>', subject: 'Next steps: final round', body: 'We would love to invite you to the final round interview.', ...over,
});

const ctx: Omit<TriageRequest, 'emails'> = {
  applications: [
    { id: 'a1', company: 'Northwind', domain: 'northwind.io', role: 'Senior Frontend Engineer', stage: 'assessment', threadIds: ['t-old'] },
    { id: 'a2', company: 'Northwind', domain: 'northwind.io', role: 'Staff Engineer', stage: 'applied', threadIds: [] },
  ],
  corrections: [{ domain: 'spammy.dev', stage: 'not-job' }],
  now: '2026-12-03T09:00:00-05:00',
};

const usage = { inputTokens: 1000, outputTokens: 200, cacheReadTokens: 800 };

test('gates obvious non-jobs without calling the model, analyzes the rest', async () => {
  const called: string[] = [];
  const fake: Extractor = async (e) => (called.push(e.id), { ok: true, extraction: base, usage });
  const out = await runTriage(createTriageWorkflow(fake), {
    ...ctx,
    emails: [
      email('job'),
      email('alert', { from: 'LinkedIn <jobs-noreply@linkedin.com>', subject: '30 new jobs for you' }),
      email('muted', { from: 'Hiring <jobs@spammy.dev>' }),
      email('receipt', { from: 'Shop <orders@shop.com>', subject: 'Your order shipped', body: 'Track your package.' }),
    ],
  });
  assert.deepEqual(called, ['job']);
  assert.deepEqual(out.results.map((r) => [r.id, r.kind, r.source]), [
    ['job', 'application_update', 'ai'],
    ['alert', 'job_alert', 'rules'],
    ['muted', 'not_job', 'rules'],
    ['receipt', 'not_job', 'rules'],
  ]);
  assert.equal(out.usage.calls, 1);
  assert.equal(out.usage.cacheReadTokens, 800);
});

test('validates model output: drops undated events and unsafe links, matches by company + role', async () => {
  const out = await runTriage(createTriageWorkflow(async () => ({ ok: true, extraction: base, usage })), { ...ctx, emails: [email('x')] });
  const r = out.results[0]!;
  assert.equal(r.applicationId, 'a1');
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0]!.start, '2026-12-07T19:00:00.000Z');
  assert.equal(r.events[0]!.meetUrl, undefined);
  assert.equal(r.contact?.email, 'dana@northwind.io');
});

test('same Gmail thread wins over the model, invented ids are ignored', async () => {
  const wf = createTriageWorkflow(async () => ({ ok: true, extraction: { ...base, matches_application_id: 'a-made-up', role: null }, usage }));
  const out = await runTriage(wf, { ...ctx, emails: [email('y', { threadId: 't-old' }), email('z')] });
  assert.equal(out.results[0]!.applicationId, 'a1'); // thread match
  assert.equal(out.results[1]!.applicationId, undefined); // two Northwind apps, no role: don't guess
});

test('falls back to the rule hint when the model call fails', async () => {
  const wf = createTriageWorkflow(async () => ({ ok: false, error: 'rate limited', usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 } }));
  const out = await runTriage(wf, { ...ctx, emails: [email('h', { hint: { stage: 'interview', company: 'Northwind' } }), email('n')] });
  assert.equal(out.results[0]!.stage, 'interview');
  assert.equal(out.results[0]!.source, 'rules');
  assert.equal(out.results[0]!.error, 'rate limited');
  assert.equal(out.results[1]!.isJob, false);
});

test('recruiter outreach maps to the outreach stage; job alerts carry no stage', async () => {
  const wf = createTriageWorkflow(async (e) => ({
    ok: true,
    usage,
    extraction: e.id === 'r' ? { ...base, kind: 'recruiter_outreach', stage: null, events: [] } : { ...base, kind: 'job_alert', stage: null },
  }));
  const out = await runTriage(wf, { ...ctx, emails: [email('r'), email('d')] });
  assert.equal(out.results[0]!.stage, 'outreach');
  assert.equal(out.results[1]!.stage, undefined);
  assert.equal(out.results[1]!.events.length, 0);
});

test('runs model calls concurrently (4 at a time)', async () => {
  let active = 0;
  let peak = 0;
  const wf = createTriageWorkflow(async () => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 30));
    active--;
    return { ok: true, extraction: base, usage };
  });
  await runTriage(wf, { ...ctx, emails: Array.from({ length: 8 }, (_, i) => email(`c${i}`)) });
  assert.equal(peak, 4);
});

test('JOBS_MODEL parses providers and chains', async () => {
  const { resolveModels } = await import('../src/llm/providers.ts');
  const saved = { ...process.env };
  process.env.XAI_API_KEY = 'x';
  delete process.env.MOONSHOT_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  process.env.AWS_REGION = 'us-east-1';
  const m = resolveModels('xai/grok-4.5, moonshotai/kimi-k3, claude-opus-5-5, bedrock/anthropic.claude-opus-5-5, bedrock/amazon.nova-pro-v1:0, deepseek/deepseek-v4-pro');
  assert.deepEqual(
    m.backends.map((b) => [b.provider, b.missing ?? 'ok']),
    [['xai', 'ok'], ['moonshotai', 'MOONSHOT_API_KEY'], ['anthropic', 'ANTHROPIC_API_KEY'], ['bedrock', 'ok'], ['bedrock', 'ok'], ['deepseek', process.env.DEEPSEEK_API_KEY ? 'ok' : 'DEEPSEEK_API_KEY']],
  );
  assert.equal(m.ready, true);
  assert.equal(m.label.split(' → ').length, 6);
  // Unconfigured backends are skipped without a network call.
  const none = resolveModels('moonshotai/kimi-k3');
  const out = await none.extract({ id: 'q', threadId: 't', date: '', from: 'a@b.c', subject: 's', body: 'b' }, ctx);
  assert.equal(out.ok, false);
  assert.match(!out.ok ? out.error : '', /MOONSHOT_API_KEY not set/);
  Object.assign(process.env, saved);
});
