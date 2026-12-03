import { useEffect, useState, type ReactNode } from 'react';
import {
  AiMagicIcon,
  AlertCircleIcon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  Briefcase01Icon,
  CheckmarkCircle02Icon,
  Mail01Icon,
  Notification03Icon,
  RefreshIcon,
  Settings02Icon,
  ShieldCheckIcon,
  Tag01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import { sendToBackground } from '@/shared/messages';
import { PIPELINE, STAGES } from '@/shared/stages';
import { actions, activeApps, companyOf, emailsOf, needsAction, nextStepOf, stageCounts, useJobsData } from '@/shared/store';
import { useSyncState, type SyncState } from '@/shared/sync-state';
import { fmtAgo, toDate } from '@/shared/time';
import type { JobsData, StageKey } from '@/shared/types';
import { Button, CompanyLogo, Icon, IconButton, IconTile, LiveDot, ProgressRing, Spinner, StagePill, StageTile, Toggle, cn } from '@/ui';

type Step = 'welcome' | 'syncing' | 'done' | 'home' | 'settings';

/** Whether a Google OAuth client ID was provided at build time (.env → WXT_GOOGLE_CLIENT_ID). */
const GOOGLE_CONFIGURED = Boolean((import.meta.env.WXT_GOOGLE_CLIENT_ID as string | undefined)?.trim());
/** Whether the AI relay was configured at build time (.env → WXT_RELAY_URL + WXT_RELAY_TOKEN). */
const AI_CONFIGURED = Boolean((import.meta.env.WXT_RELAY_URL as string | undefined)?.trim() && (import.meta.env.WXT_RELAY_TOKEN as string | undefined)?.trim());

function Shell({ right, left, children }: { right?: ReactNode; left?: ReactNode; children: ReactNode }) {
  return (
    <div className="w-[400px] bg-surface font-sans text-ink">
      <header className="flex items-center gap-2.5 px-[18px] pt-3.5 pb-3">
        {left ?? <IconTile icon={Briefcase01Icon} size="s" tone="solid" />}
        <span className="flex-1 text-body font-medium">Jobs for Gmail</span>
        {right}
      </header>
      <div className="flex flex-col gap-[18px] px-5 pt-1.5 pb-5">{children}</div>
    </div>
  );
}

const StepCount = ({ n }: { n: number }) => <span className="text-caption text-ink-3">Step {n} of 3</span>;

function ErrorNote({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-stage-rejected/30 bg-stage-soft px-3 py-2.5">
      <p className="flex gap-2 text-caption text-stage-ink">
        <Icon icon={AlertCircleIcon} size={16} className="shrink-0 text-stage-rejected" />
        {message}
      </p>
      {action}
    </div>
  );
}

/** Focus the user's Gmail tab (or open one) and ask it to show the Jobs page. */
async function openJobsInGmail(view: 'board' | 'list' = 'board', selectedId?: string) {
  try {
    await browser.storage.local.set({ 'jobs.pendingOpen': { view, selectedId, at: Date.now() } });
    const [tab] = await browser.tabs.query({ url: 'https://mail.google.com/*' });
    if (tab?.id) {
      await browser.tabs.update(tab.id, { active: true });
      if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
    } else {
      await browser.tabs.create({ url: 'https://mail.google.com/mail/u/0/#inbox' });
    }
    window.close();
  } catch {
    window.open('https://mail.google.com/mail/u/0/#inbox', '_blank');
  }
}

function Welcome({ onContinue, onDemo, error }: { onContinue: () => void; onDemo: () => void; error?: string }) {
  const preview: { name: string; stage: StageKey }[] = [
    { name: 'Northwind', stage: 'interview' },
    { name: 'Lumen Labs', stage: 'offer' },
    { name: 'Kestrel AI', stage: 'assessment' },
  ];
  return (
    <Shell right={<StepCount n={1} />}>
      <div className="relative h-44 overflow-hidden rounded-[18px] bg-canvas">
        {preview.map((a, i) => (
          <div key={a.name} style={{ top: 16 + i * 52, left: 40 + (i % 2) * 16, opacity: 1 - i * 0.18 }} className="absolute flex w-[280px] items-center gap-2.5 rounded-xl bg-surface px-2.5 py-2 shadow-sm">
            <CompanyLogo name={a.name} size={26} />
            <span className="flex-1 text-small font-medium">{a.name}</span>
            <StagePill stage={a.stage} />
          </div>
        ))}
      </div>
      <div>
        <h1 className="text-h1">Every job email, organized for you</h1>
        <p className="mt-1.5 text-body text-ink-2">Connect Gmail once. We'll find your applications, interviews and offers and keep them up to date.</p>
      </div>
      {error && <ErrorNote message={error} />}
      {GOOGLE_CONFIGURED ? (
        <Button size="l" icon={Mail01Icon} full onClick={onContinue}>
          Continue with Gmail
        </Button>
      ) : (
        <ErrorNote
          message="Gmail connection isn't set up in this build yet: add your Google OAuth client ID to .env (WXT_GOOGLE_CLIENT_ID) and rebuild. See README."
          action={
            <Button variant="secondary" full onClick={onDemo}>
              Explore with demo data
            </Button>
          }
        />
      )}
      <p className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2.5 text-caption text-ink-2">
        <Icon icon={ShieldCheckIcon} size={16} className="shrink-0" />
        {AI_CONFIGURED
          ? 'Reads likely job emails and sorts them with AI (Claude); email text is processed, not stored. Adds Jobs labels. Never sends, deletes or sells your email.'
          : 'Reads email metadata (sender, subject, preview) and adds Jobs labels. Never sends, deletes or sells your email.'}
      </p>
    </Shell>
  );
}

const PHASES = ['Connected to Gmail', 'Checking emails', 'Finding job emails', 'Organizing by company', 'Creating labels in Gmail'];

/** Progress 0…1 from the background's sync state. */
function liveProgress(s: SyncState) {
  if (s.status === 'done') return 1;
  if (s.status === 'auth') return 0.02;
  if (s.phase <= 1) return 0.05;
  if (s.phase === 2) {
    const fetched = s.total ? s.checked / s.total : 0;
    // With AI: first 30% for fetching, next 30% for the model reading candidates.
    return s.toAnalyze ? 0.1 + 0.3 * fetched + 0.3 * ((s.analyzed ?? 0) / s.toAnalyze) : 0.1 + 0.6 * fetched;
  }
  return s.phase === 3 ? 0.8 : 0.92;
}

/** First sync. `live` = real Gmail progress; without it, a short simulated run over demo data. */
function Syncing({ data, live, onDone, onRetry, frozen }: { data: JobsData; live?: SyncState; onDone: () => void; onRetry: () => void; frozen?: number }) {
  const [sim, setSim] = useState(frozen ?? 0.04);
  useEffect(() => {
    if (live || frozen !== undefined) return;
    const id = window.setInterval(() => setSim((v) => Math.min(1, v + 0.012)), 70);
    return () => window.clearInterval(id);
  }, [live, frozen]);

  const p = live ? liveProgress(live) : sim;
  const phase = live ? (live.status === 'done' ? 5 : live.status === 'auth' ? 0 : live.phase) : p >= 1 ? 5 : p < 0.5 ? 1 : p < 0.7 ? 2 : p < 0.9 ? 3 : 4;
  useEffect(() => {
    if (phase >= 5) {
      const t = window.setTimeout(onDone, 500);
      return () => window.clearTimeout(t);
    }
  }, [phase, onDone]);

  const apps = activeApps(data);
  const total = live ? live.total : 2870;
  const checked = live ? live.checked : Math.round(total * Math.min(1, p / 0.5));
  const found = live ? live.found : Math.round(data.emails.length * Math.max(0, Math.min(1, (p - 0.3) / 0.4)));
  const title = live?.status === 'auth' ? 'Waiting for Google sign-in' : ['Connecting', 'Checking your mail', 'Finding job emails', 'Organizing by company', 'Creating your labels', 'Done'][phase];
  const grouped = phase >= 3 ? apps.slice(0, 3) : [];

  if (live?.status === 'error') {
    return (
      <Shell right={<StepCount n={2} />}>
        <h1 className="text-h2">Sync didn't finish</h1>
        <ErrorNote
          message={live.error ?? 'Something went wrong.'}
          action={
            <Button variant="secondary" icon={RefreshIcon} onClick={onRetry}>
              Try again
            </Button>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell right={<StepCount n={2} />}>
      <div className="flex items-center gap-4">
        <ProgressRing value={p}>
          <span className="text-h3">{Math.round(p * 100)}%</span>
        </ProgressRing>
        <div>
          <h1 className="text-h2">{title}</h1>
          <p className="text-small text-ink-3">
            {live?.status === 'auth' ? 'Finish signing in in the Google window' : `${checked.toLocaleString()} of ${total.toLocaleString()} emails checked`}
          </p>
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {PHASES.map((label, i) => {
          const state = (i === 0 && phase > 0) || i < phase ? 'done' : i === phase ? 'doing' : 'todo';
          return (
            <li key={label} className={cn('flex items-center gap-3 rounded-xl px-2.5 py-[9px] transition', state === 'doing' && 'bg-brand-softer')}>
              <span className="inline-flex size-6 items-center justify-center">
                {state === 'done' && (
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand text-white">
                    <Icon icon={Tick02Icon} size={14} />
                  </span>
                )}
                {state === 'doing' && <Spinner size={22} />}
                {state === 'todo' && <span className="size-6 rounded-full border-[1.5px] border-line-strong" />}
              </span>
              <span className="flex-1">
                <span className={cn('block text-small font-medium', state === 'todo' && 'text-ink-3')}>{label}</span>
                {i === 0 && live?.account && <span className="block text-caption text-ink-3">{live.account}</span>}
                {state === 'doing' && i === 1 && <span className="block text-caption text-brand">{total.toLocaleString()} candidates</span>}
                {state === 'doing' && i === 2 && (
                  <span className="block text-caption text-brand">
                    {live?.toAnalyze ? `Reading ${live.analyzed ?? 0} of ${live.toAnalyze} with AI` : `${found} job emails found`}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {grouped.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-overline text-ink-3">JUST GROUPED</p>
          {grouped.map((a, i) => (
            <div key={a.id} className={cn('flex items-center gap-2.5 rounded-xl px-2 py-[7px]', i === grouped.length - 1 && 'bg-canvas')}>
              <CompanyLogo name={companyOf(data, a).name} size={28} />
              <span className="flex-1">
                <span className="block text-small font-medium">{companyOf(data, a).name}</span>
                <span className="block text-caption text-ink-3">{emailsOf(data, a.id).length} emails</span>
              </span>
              <StagePill stage={a.stage} />
            </div>
          ))}
        </div>
      )}
      <Button size="l" variant="secondary" full onClick={() => window.close()}>
        Keep going in the background
      </Button>
    </Shell>
  );
}

function NotifyToggle({ data }: { data: JobsData }) {
  const on = Boolean(data.settings.notify.interview || data.settings.notify.offer);
  return (
    <div className="flex items-center gap-2.5">
      <Icon icon={Notification03Icon} size={18} className="text-ink-2" />
      <span className="flex-1">
        <span className="block text-small font-medium">Notify me about interviews & offers</span>
        <span className="block text-caption text-ink-3">You can change this anytime</span>
      </span>
      <Toggle checked={on} onChange={(v) => actions.setSettings({ notify: { interview: v, offer: v } })} label="Notify me about interviews and offers" />
    </div>
  );
}

function Done({ data, onOpen }: { data: JobsData; onOpen: () => void }) {
  const apps = activeApps(data);
  const counts = stageCounts(data);
  const companies = new Set(apps.map((a) => a.companyId)).size;
  const action = apps.filter((a) => needsAction(data, a)).length;
  const labels = (['interview', 'offer', 'applied', 'assessment', 'rejected'] as StageKey[]).filter((s) => counts[s] > 0);
  return (
    <Shell right={<StepCount n={3} />}>
      <div className="flex flex-col items-center gap-2.5 pt-1.5 text-center">
        <span className="inline-flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Icon icon={CheckmarkCircle02Icon} size={32} />
        </span>
        <h1 className="text-h1">You're all set</h1>
        <p className="text-small text-ink-2">
          {apps.length ? 'Your job emails are organized in Jobs, right after Inbox.' : "No job emails found yet. We'll keep listening and sort new ones as they arrive."}
        </p>
      </div>
      <div className="flex gap-2">
        {[
          [apps.length, 'Applications'],
          [companies, 'Companies'],
          [action, 'Need action'],
        ].map(([n, l]) => (
          <div key={l} className="flex flex-1 flex-col items-center rounded-[14px] bg-canvas py-2.5">
            <span className={cn('text-h1', l === 'Need action' && 'text-brand')}>{n}</span>
            <span className="text-caption text-ink-3">{l}</span>
          </div>
        ))}
      </div>
      {labels.length > 0 && data.settings.applyLabels && (
        <div className="rounded-[14px] border border-line px-3.5 py-3">
          <p className="flex items-center gap-2 text-small font-medium">
            <Icon icon={Tag01Icon} size={16} className="text-ink-2" />
            Labels added in Gmail
          </p>
          <ul className="mt-1.5 font-gmail text-[13px] text-gmail-ink-2">
            <li className="flex py-0.5 font-medium">
              <span className="flex-1">Jobs</span>
              <span className="text-ink-3">{data.emails.length}</span>
            </li>
            {labels.map((s) => (
              <li key={s} className="flex py-0.5 pl-3">
                <span className="flex-1">{s === 'offer' ? 'Offers' : STAGES[s].label}</span>
                <span className="text-ink-3">{data.emails.filter((e) => e.stage === s).length}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <NotifyToggle data={data} />
      <Button size="l" icon={ArrowRight02Icon} full onClick={onOpen}>
        Open Jobs in Gmail
      </Button>
    </Shell>
  );
}

function Home({ data, sync, onSettings }: { data: JobsData; sync: SyncState | null; onSettings: () => void }) {
  const [syncing, setSyncing] = useState(false);
  const apps = activeApps(data);
  const counts = stageCounts(data);
  const todo = apps.filter((a) => needsAction(data, a));
  const active = PIPELINE.reduce((n, s) => n + (s === 'rejected' ? 0 : counts[s]), 0);
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase();
  const account = data.settings.account?.email;

  const syncNow = async () => {
    setSyncing(true);
    await sendToBackground({ type: 'syncNow' }).catch(() => {});
    setSyncing(false);
  };

  return (
    <Shell right={<IconButton icon={Settings02Icon} label="Settings" size={32} onClick={onSettings} />}>
      <div>
        <p className="text-overline text-brand">{today}</p>
        <h1 className="text-h1">{todo.length ? `${todo.length} thing${todo.length === 1 ? '' : 's'} to do` : 'All caught up'}</h1>
      </div>
      {sync?.status === 'error' && account && (
        <ErrorNote
          message={`Sync problem: ${sync.error ?? 'unknown error'}`}
          action={
            <Button variant="secondary" icon={RefreshIcon} onClick={() => void sendToBackground({ type: 'connect' })}>
              Reconnect Gmail
            </Button>
          }
        />
      )}
      <div className="rounded-[18px] border border-line p-3.5">
        <div className="flex text-small font-medium">
          <span className="flex-1">Pipeline</span>
          <span className="text-caption text-ink-3">{active} active</span>
        </div>
        <div className="mt-2.5 flex gap-[3px]">
          {PIPELINE.filter((s) => counts[s] > 0).map((s) => (
            <span key={s} style={{ flexGrow: counts[s] }} className={cn('h-2.5 rounded-full', STAGES[s].bg)} />
          ))}
          {active === 0 && counts.rejected === 0 && <span className="h-2.5 flex-1 rounded-full bg-sunken" />}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5">
          {PIPELINE.map((s) => (
            <span key={s} className="flex items-center gap-1.5 text-caption text-ink-2">
              <span className={cn('size-2 rounded-full', STAGES[s].bg)} />
              {STAGES[s].label} {counts[s]}
            </span>
          ))}
        </div>
      </div>
      {todo.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {todo.slice(0, 4).map((a) => {
            const next = nextStepOf(data, a);
            return (
              <li key={a.id}>
                <button type="button" onClick={() => openJobsInGmail('board', a.id)} className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2 pr-2.5 text-left hover:bg-hover">
                  <StageTile stage={a.stage} size="m" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-medium">
                      {next?.label ?? 'Follow up'} · {companyOf(data, a).name}
                    </span>
                    <span className="block truncate text-caption text-ink-3">{a.summary ?? a.role}</span>
                  </span>
                  <span className="inline-flex size-8 items-center justify-center rounded-[10px] text-ink-3 group-hover:bg-brand group-hover:text-white">
                    <Icon icon={ArrowRight01Icon} size={16} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex items-center gap-2 text-caption text-ink-3">
        <LiveDot />
        <span className="flex-1 truncate">
          {account ? `${account} · synced ${sync?.lastSyncAt ? `${fmtAgo(toDate(sync.lastSyncAt))} ago`.replace('now ago', 'just now') : 'soon'}` : 'Demo data · connect Gmail in Settings'}
        </span>
        {account && (
          <button type="button" onClick={() => void syncNow()} disabled={syncing} className="inline-flex cursor-pointer items-center gap-1 text-caption text-brand disabled:opacity-50">
            <Icon icon={RefreshIcon} size={12} className={syncing ? 'animate-spin' : ''} />
            Sync now
          </button>
        )}
      </div>
      <Button size="l" icon={Briefcase01Icon} full onClick={() => openJobsInGmail('board')}>
        Open Jobs in Gmail
      </Button>
      <p className="-mt-2 flex items-center justify-center gap-1.5 text-caption text-ink-3">
        <Icon icon={AiMagicIcon} size={12} /> {AI_CONFIGURED && data.settings.ai ? 'Sorted with AI' : 'Sorted by keyword rules'}
      </p>
    </Shell>
  );
}

function Settings({ data, onBack, onConnect }: { data: JobsData; onBack: () => void; onConnect: () => void }) {
  const [confirm, setConfirm] = useState<null | 'reset' | 'disconnect'>(null);
  const rows: StageKey[] = ['interview', 'offer', 'assessment', 'rejected', 'outreach'];
  const account = data.settings.account?.email;
  return (
    <Shell left={<IconButton icon={ArrowLeft02Icon} label="Back" size={32} onClick={onBack} />}>
      <h1 className="text-h1">Settings</h1>

      <section className="flex flex-col gap-2.5 rounded-[18px] border border-line p-3.5">
        <p className="text-small font-medium">Gmail</p>
        {account ? (
          <>
            <p className="text-caption text-ink-2">
              Connected as <span className="font-medium text-ink">{account}</span>
            </p>
            <div className="flex items-center gap-2.5">
              <span className="flex-1">
                <span className="block text-small">Add Jobs labels in Gmail</span>
                <span className="block text-caption text-ink-3">Jobs/Interviewing, Jobs/Offers…</span>
              </span>
              <Toggle checked={data.settings.applyLabels} onChange={(v) => actions.setSettings({ applyLabels: v })} label="Add Jobs labels in Gmail" />
            </div>
            {AI_CONFIGURED && (
              <div className="flex items-center gap-2.5">
                <span className="flex-1">
                  <span className="block text-small">Sort with AI</span>
                  <span className="block text-caption text-ink-3">Claude reads likely job emails. Off: keyword rules only</span>
                </span>
                <Toggle checked={data.settings.ai} onChange={(v) => actions.setSettings({ ai: v })} label="Sort with AI" />
              </div>
            )}
            {confirm === 'disconnect' ? (
              <div className="flex gap-2">
                <Button
                  variant="dark"
                  onClick={() => {
                    void sendToBackground({ type: 'disconnect' });
                    setConfirm(null);
                  }}
                >
                  Disconnect
                </Button>
                <Button variant="secondary" onClick={() => setConfirm(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirm('disconnect')}>
                Disconnect Gmail
              </Button>
            )}
          </>
        ) : (
          <>
            <p className="text-caption text-ink-3">Not connected. You're looking at demo data.</p>
            {GOOGLE_CONFIGURED ? (
              <Button icon={Mail01Icon} onClick={onConnect}>
                Connect Gmail
              </Button>
            ) : (
              <p className="text-caption text-stage-ink">Add WXT_GOOGLE_CLIENT_ID to .env and rebuild to enable Gmail.</p>
            )}
          </>
        )}
      </section>

      <section className="rounded-[18px] border border-line p-3.5">
        <p className="mb-2 text-small font-medium">Notify me about</p>
        <div className="flex flex-col gap-2.5">
          {rows.map((s) => (
            <div key={s} className="flex items-center gap-2.5">
              <StagePill stage={s} />
              <span className="flex-1" />
              <Toggle checked={Boolean(data.settings.notify[s])} onChange={(v) => actions.setSettings({ notify: { [s]: v } })} label={`Notify about ${STAGES[s].label}`} />
            </div>
          ))}
        </div>
        <p className="mt-2.5 text-caption text-ink-3">Desktop notifications for new emails found by background sync.</p>
      </section>

      {!account && (
        <section className="flex flex-col gap-2 rounded-[18px] border border-line p-3.5">
          <p className="text-small font-medium">Demo data</p>
          {confirm === 'reset' ? (
            <div className="flex gap-2">
              <Button
                variant="dark"
                icon={RefreshIcon}
                onClick={() => {
                  actions.resetDemo();
                  setConfirm(null);
                }}
              >
                Yes, reset
              </Button>
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="secondary" icon={RefreshIcon} onClick={() => setConfirm('reset')}>
              Reset demo data
            </Button>
          )}
        </section>
      )}
      <Button variant="ghost" onClick={() => actions.setSettings({ onboarded: false })}>
        Replay onboarding
      </Button>
    </Shell>
  );
}

export function PopupApp({ forceStep, frozenProgress }: { forceStep?: Step; frozenProgress?: number }) {
  const data = useJobsData();
  const sync = useSyncState();
  const [step, setStep] = useState<Step | null>(forceStep ?? null);
  const [mode, setMode] = useState<'gmail' | 'demo'>('gmail');
  const [error, setError] = useState<string>();

  // Decide where to land when the popup opens (it may reopen mid-sync after the Google window).
  useEffect(() => {
    if (forceStep || !data || !sync || step) return;
    if (sync.status === 'auth' || sync.status === 'running') setStep('syncing');
    else if (!data.settings.onboarded && data.settings.account && sync.status === 'done') setStep('done');
    else setStep(data.settings.onboarded ? 'home' : 'welcome');
  }, [forceStep, data, sync, step]);

  // "Replay onboarding" from Settings flips the flag back.
  useEffect(() => {
    if (!forceStep && data && !data.settings.onboarded && step === 'settings') setStep('welcome');
  }, [data, step, forceStep]);

  const connect = () => {
    setError(undefined);
    setMode('gmail');
    setStep('syncing');
    // The Google window takes focus and may close this popup; the worker carries on and the
    // popup resumes from the stored sync state when reopened.
    void sendToBackground({ type: 'connect' }).then((r) => {
      if (!r.ok) {
        setError(r.error);
        setStep('welcome');
      }
    });
  };

  if (!data || !step) return <div className="h-40 w-[400px]" />;
  if (step === 'welcome')
    return (
      <Welcome
        error={error}
        onContinue={connect}
        onDemo={() => {
          setMode('demo');
          setStep('syncing');
        }}
      />
    );
  if (step === 'syncing')
    return (
      <Syncing
        data={data}
        live={mode === 'gmail' && !forceStep && sync && sync.status !== 'idle' ? sync : undefined}
        frozen={frozenProgress}
        onDone={() => setStep('done')}
        onRetry={connect}
      />
    );
  if (step === 'done')
    return (
      <Done
        data={data}
        onOpen={() => {
          actions.setSettings({ onboarded: true });
          void openJobsInGmail('board');
        }}
      />
    );
  if (step === 'settings') return <Settings data={data} onBack={() => setStep('home')} onConnect={connect} />;
  return <Home data={data} sync={sync} onSettings={() => setStep('settings')} />;
}
