/**
 * Accuracy check against labeled emails using the real model (costs a few cents per run).
 *   pnpm eval                      # uses JOBS_MODEL (default claude-opus-5-5)
 *   JOBS_MODEL=xai/grok-4.5 pnpm eval
 *   JOBS_MODEL=moonshotai/kimi-k3 pnpm eval
 *   JOBS_MODEL=bedrock/amazon.nova-pro-v1:0 pnpm eval
 * Add real (anonymized) misses from your mailbox to cases.ts as you find them.
 */
import { resolveModels } from '../src/llm/providers.ts';
import { createTriageWorkflow, runTriage } from '../src/pipeline/triage-workflow.ts';
import { CASES, CONTEXT } from './cases.ts';

const models = resolveModels();
if (!models.ready) {
  console.error(`No credentials for ${models.label}: set ${models.backends.map((b) => b.missing).filter(Boolean).join(', ')} in relay/.env.`);
  process.exit(1);
}

const out = await runTriage(createTriageWorkflow(models.extract, models.label), { ...CONTEXT, emails: CASES.map((c) => c.email) });
let pass = 0;
for (const c of CASES) {
  const r = out.results.find((x) => x.id === c.email.id)!;
  const checks: [string, boolean][] = [
    ['kind', r.kind === c.expect.kind],
    ['stage', r.stage === c.expect.stage],
    ...(c.expect.company ? [['company', r.company?.toLowerCase() === c.expect.company.toLowerCase()] as [string, boolean]] : []),
    ...('applicationId' in c.expect ? [['match', r.applicationId === c.expect.applicationId] as [string, boolean]] : []),
    ...(c.expect.events !== undefined ? [['events', r.events.length === c.expect.events] as [string, boolean]] : []),
  ];
  const ok = checks.every(([, v]) => v);
  pass += ok ? 1 : 0;
  const failed = checks.filter(([, v]) => !v).map(([k]) => k);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name.padEnd(44)} ${r.kind}/${r.stage ?? '-'} ${r.company ?? ''} ${r.applicationId ?? ''} "${r.category}"${failed.length ? `  ✗ ${failed.join(',')}` : ''}${r.error ? `  (${r.error})` : ''}`);
}
const { inputTokens, outputTokens, cacheReadTokens, calls } = out.usage;
console.log(`\n${pass}/${CASES.length} passed · model ${out.model} · ${calls} calls · ${inputTokens} in (+${cacheReadTokens} cached) / ${outputTokens} out tokens`);
