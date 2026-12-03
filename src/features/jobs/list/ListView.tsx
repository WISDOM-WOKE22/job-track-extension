import { useMemo, useState } from 'react';
import {
  Archive02Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  FlashIcon,
  HelpCircleIcon,
  HourglassIcon,
  Mail01Icon,
  Message01Icon,
  PencilEdit02Icon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { PIPELINE, STAGES } from '@/shared/stages';
import { openEmailInGmail } from '@/shared/links';
import { PROGRESS, actions, emailsOf, lastActivity, needsAction, nextStepOf, reviewQueue } from '@/shared/store';
import { fmtListDate, toDate } from '@/shared/time';
import type { Application, JobEmail, StageKey } from '@/shared/types';
import { CategoryChip, CompanyLogo, Icon, Menu, NextStepChip, ProgressSegments, StagePill, StageTile, cn } from '@/ui';
import { SortMenu } from '../board/BoardView';
import { ReviewList } from '../ReviewList';
import { useJobs, type StageFilter } from '../store';

type GroupBy = 'application' | 'stage';
const MOVE_TARGETS: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'outreach'];

/** Jump to this exact email in Gmail (thread id → Message-ID → subject, most precise first). */
function openEmail(e: JobEmail, account?: string) {
  actions.markEmailRead(e.id);
  openEmailInGmail(e, account);
}

function StageTabs({ value, onChange, counts }: { value: StageFilter; onChange: (f: StageFilter) => void; counts: Record<string, number> }) {
  const tabs: { key: StageFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'action', label: 'Needs action' },
    ...((counts.review ?? 0) > 0 || value === 'review' ? [{ key: 'review' as StageFilter, label: 'Needs review' }] : []),
    ...[...PIPELINE, 'outreach' as StageKey].map((s) => ({ key: s as StageFilter, label: STAGES[s].label })),
  ];
  return (
    <div role="tablist" aria-label="Filter by stage" className="flex flex-wrap items-center gap-1.5">
      {tabs.map((t) => {
        const active = t.key === value;
        const isStage = t.key !== 'all' && t.key !== 'action' && t.key !== 'review';
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(t.key)}
            className={cn('inline-flex cursor-pointer items-center gap-2 rounded-xl py-1.5 pr-3 pl-2 text-small font-medium transition', active ? 'bg-inverse text-on-inverse' : 'border border-line text-ink hover:bg-hover')}
          >
            {isStage ? (
              <StageTile stage={t.key as StageKey} size="xs" />
            ) : (
              <span className={cn('inline-flex size-6 items-center justify-center rounded-lg', active ? 'bg-on-inverse text-inverse' : 'bg-brand text-white')}>
                <Icon icon={t.key === 'review' ? HelpCircleIcon : FlashIcon} size={14} />
              </span>
            )}
            {t.label}
            <span className={cn('text-caption', active ? 'text-on-inverse/70' : 'text-ink-3')}>{counts[t.key] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}

function EmailRow({ email, indent = true, onMoved }: { email: JobEmail; indent?: boolean; onMoved: (s: StageKey) => void }) {
  const { showToast, openEmailPreview, data } = useJobs();
  const account = data.settings.account?.email;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openEmailPreview(email.id)}
      onKeyDown={(e) => e.key === 'Enter' && openEmailPreview(email.id)}
      className={cn('group relative flex h-[52px] cursor-pointer items-center gap-3.5 border-b border-line bg-surface pr-5 transition hover:bg-hover', indent ? 'pl-[72px]' : 'pl-5')}
    >
      <span className="w-2 shrink-0">{email.unread && <span className="block size-2 rounded-full bg-brand" aria-label="Unread" />}</span>
      <StageTile stage={email.stage} size="xs" className="size-7 rounded-[9px]" />
      <span className={cn('w-[150px] shrink-0 truncate text-small', email.unread ? 'font-medium text-ink' : 'text-ink-2')}>{email.from}</span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-small">
        <span className={cn('shrink-0', email.unread ? 'font-medium' : '')}>{email.subject}</span>
        <span className="text-ink-3">—</span>
        <span className="truncate text-ink-3">{email.snippet}</span>
      </span>
      <span className="flex w-[150px] shrink-0 items-center gap-1.5">
        <CategoryChip stage={email.stage} label={email.category} />
        {email.review && (
          <span title="The AI wasn't sure. Check it under Needs review." className="rounded-full bg-brand-soft px-1.5 text-caption text-brand-ink">
            ?
          </span>
        )}
      </span>
      <span className="w-16 shrink-0 text-right text-caption text-ink-3 group-hover:invisible">{fmtListDate(toDate(email.date))}</span>
      {/* Hover quick actions */}
      <span className="absolute right-4 hidden items-center gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-md group-focus-within:flex group-hover:flex" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => openEmail(email, account)} title="Open this email in Gmail" className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg py-1.5 pr-2.5 pl-2 text-caption text-ink-2 hover:bg-hover">
          <Icon icon={ViewIcon} size={14} /> Open in Gmail
        </button>
        <Menu
          width={200}
          trigger={({ toggle }) => (
            <button type="button" onClick={toggle} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg py-1.5 pr-2.5 pl-2 text-caption text-ink-2 hover:bg-brand-soft hover:text-brand-ink">
              <Icon icon={PencilEdit02Icon} size={14} /> Move
            </button>
          )}
          sections={[
            {
              title: 'Move this email to',
              items: MOVE_TARGETS.map((s) => ({ label: STAGES[s].label, checked: s === email.stage, lead: <StageTile stage={s} size="xs" />, onSelect: () => onMoved(s) })),
            },
            {
              items: [
                {
                  label: 'Not a job email',
                  icon: Archive02Icon,
                  danger: true,
                  onSelect: () => {
                    actions.reclassifyEmail(email.id, 'not-job', false);
                    showToast('Removed from Jobs');
                  },
                },
              ],
            },
          ]}
        />
        <button
          type="button"
          onClick={() => {
            actions.archiveEmail(email.id);
            showToast('Email archived from Jobs');
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg py-1.5 pr-2.5 pl-2 text-caption text-ink-2 hover:bg-hover"
        >
          <Icon icon={Archive02Icon} size={14} /> Archive
        </button>
      </span>
    </div>
  );
}

function GroupHeader({ app, open, onToggle, onOpen }: { app: Application; open: boolean; onToggle: () => void; onOpen: () => void }) {
  const { company, data } = useJobs();
  const c = company(app);
  const next = nextStepOf(data, app);
  const count = emailsOf(data, app.id).length;
  return (
    <div className={cn('flex items-center gap-3.5 border-b border-line py-3 pr-5 pl-4', open ? 'bg-canvas' : 'bg-surface')}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? 'Collapse' : 'Expand'} className="cursor-pointer rounded-md p-0.5 text-ink-2 hover:bg-hover">
        <Icon icon={open ? ArrowDown01Icon : ArrowRight01Icon} size={18} />
      </button>
      <button type="button" onClick={onOpen} className="flex w-[290px] shrink-0 cursor-pointer items-center gap-3.5 text-left">
        <CompanyLogo name={c.name} />
        <span className="min-w-0">
          <span className="block truncate text-h3 hover:underline">{c.name}</span>
          <span className="block truncate text-caption text-ink-3">
            {app.role} · {app.location}
          </span>
        </span>
      </button>
      <StagePill stage={app.stage} />
      <ProgressSegments stage={app.stage} value={PROGRESS[app.stage]} className="w-[110px]" />
      <span className="flex-1" />
      {next && (
        <NextStepChip icon={next.kind === 'deadline' ? HourglassIcon : next.kind === 'reply' ? Message01Icon : Calendar03Icon} tone={next.urgent ? 'brand' : 'neutral'}>
          {next.label}
        </NextStepChip>
      )}
      <span className="inline-flex w-[84px] items-center gap-1.5 text-caption text-ink-2">
        <Icon icon={Mail01Icon} size={14} className="text-ink-3" />
        {count} {count === 1 ? 'email' : 'emails'}
      </span>
      <span className="w-14 text-right text-caption text-ink-3">{lastActivity(data, app)}</span>
    </div>
  );
}

export function ListView() {
  const { data, visibleApps, openApplication, stageFilter, setStageFilter, showToast, query } = useJobs();
  const [groupBy, setGroupBy] = useState<GroupBy>('application');
  const [open, setOpen] = useState<Set<string>>(() => new Set(visibleApps.filter((a) => needsAction(data, a)).map((a) => a.id)));

  const visibleIds = new Set(visibleApps.map((a) => a.id));
  const liveEmails = data.emails.filter((e) => !e.archived && visibleIds.has(e.applicationId)).sort((a, b) => b.date.localeCompare(a.date));

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: liveEmails.length, action: visibleApps.filter((a) => needsAction(data, a)).length, review: reviewQueue(data).length };
    for (const s of [...PIPELINE, 'outreach' as StageKey]) c[s] = liveEmails.filter((e) => e.stage === s).length;
    return c;
  }, [liveEmails, visibleApps, data]);

  const emailMatches = (e: JobEmail) => stageFilter === 'all' || stageFilter === 'action' || e.stage === stageFilter;
  const appMatches = (a: Application) =>
    stageFilter === 'all' ? true : stageFilter === 'action' ? needsAction(data, a) : liveEmails.some((e) => e.applicationId === a.id && e.stage === stageFilter);

  const moveEmail = (email: JobEmail, s: StageKey) => {
    actions.reclassifyEmail(email.id, s, false);
    showToast(`Moved to ${STAGES[s].label}`);
  };

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const apps = visibleApps.filter(appMatches);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 pr-7">
      <div className="flex items-start gap-3">
        <StageTabs value={stageFilter} onChange={setStageFilter} counts={counts} />
        <span className="flex-1" />
        <Menu
          width={200}
          trigger={({ toggle: t }) => (
            <button type="button" onClick={t} className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] bg-canvas px-2.5 py-[7px] text-small whitespace-nowrap">
              <span className="text-caption text-ink-3">Group by</span>
              <span className="font-medium">{groupBy === 'application' ? 'Application' : 'Stage'}</span>
              <Icon icon={ArrowDown01Icon} size={14} className="text-ink-2" />
            </button>
          )}
          sections={[
            {
              items: [
                { label: 'Application', checked: groupBy === 'application', onSelect: () => setGroupBy('application') },
                { label: 'Stage', checked: groupBy === 'stage', onSelect: () => setGroupBy('stage') },
              ],
            },
          ]}
        />
        {groupBy === 'application' && <SortMenu />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-[20px] border border-line bg-surface">
        {stageFilter === 'review' && <ReviewList />}
        {stageFilter !== 'review' && groupBy === 'application' &&
          apps.map((app) => {
            const isOpen = open.has(app.id);
            const appEmails = emailsOf(data, app.id).filter(emailMatches);
            return (
              <div key={app.id}>
                <GroupHeader app={app} open={isOpen} onToggle={() => toggle(app.id)} onOpen={() => openApplication(app.id)} />
                {isOpen && appEmails.map((e) => <EmailRow key={e.id} email={e} onMoved={(s) => moveEmail(e, s)} />)}
                {isOpen && appEmails.length === 0 && <p className="border-b border-line py-3 pl-[72px] text-small text-ink-3">No emails linked yet.</p>}
              </div>
            );
          })}

        {stageFilter !== 'review' && groupBy === 'stage' &&
          [...PIPELINE, 'outreach' as StageKey]
            .filter((s) => stageFilter === 'all' || stageFilter === 'action' || s === stageFilter)
            .map((s) => {
              const items = liveEmails.filter((e) => e.stage === s && (stageFilter !== 'action' || needsAction(data, data.applications.find((a) => a.id === e.applicationId)!)));
              if (!items.length) return null;
              return (
                <div key={s}>
                  <div className="flex items-center gap-2.5 border-b border-line bg-canvas px-5 py-2.5">
                    <StageTile stage={s} size="xs" />
                    <span className="text-h3">{STAGES[s].label}</span>
                    <span className="text-caption text-ink-3">{items.length}</span>
                  </div>
                  {items.map((e) => (
                    <EmailRow key={e.id} email={e} indent={false} onMoved={(st) => moveEmail(e, st)} />
                  ))}
                </div>
              );
            })}

        {stageFilter !== 'review' && (groupBy === 'application' ? apps.length === 0 : !liveEmails.some(emailMatches)) && (
          <p className="p-10 text-center text-small text-ink-3">{query ? `Nothing matches “${query}”.` : 'No emails in this stage yet.'}</p>
        )}
      </div>
    </div>
  );
}
