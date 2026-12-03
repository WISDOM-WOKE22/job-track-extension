import { useState } from 'react';
import {
  AiMagicIcon,
  ArrowRight02Icon,
  Briefcase01Icon,
  Calendar03Icon,
  CancelCircleIcon,
  Mail01Icon,
  PencilEdit02Icon,
  SentIcon,
  ShieldCheckIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import { addEventToCalendar, confirmSlot, emailContact } from '@/shared/replies';
import { STAGES } from '@/shared/stages';
import { actions, emailsOf, proposedOf, upcomingEventOf } from '@/shared/store';
import { fmtTime, toDate } from '@/shared/time';
import type { Application, Company, JobEmail, JobsData, StageKey } from '@/shared/types';
import { Button, Icon, StagePill, StageTile, Toggle, cn } from '@/ui';
import { ReviewActions, reviewEffect } from '../jobs/ReviewList';

const OPTIONS: StageKey[] = ['interview', 'assessment', 'offer', 'rejected', 'applied', 'outreach'];
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/** "Move this email to…" correction menu behind "Not right?". */
function FixMenu({ current, onPick }: { current: StageKey; onPick: (s: StageKey | 'not-job', remember: boolean) => void }) {
  const [remember, setRemember] = useState(true);
  return (
    <div role="dialog" aria-label="Fix classification" className="absolute top-full right-0 z-20 mt-2 w-[340px] rounded-[20px] border border-line bg-surface p-3.5 shadow-lg">
      <p className="px-1 text-h3">Move this email to…</p>
      <p className="px-1 text-caption text-ink-3">Saved for this email; remembered for the sender if the toggle is on.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {OPTIONS.map((s) => {
          const on = s === current;
          return (
            <button
              key={s}
              type="button"
              onClick={() => onPick(s, remember)}
              className={cn('flex cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-left text-small font-medium transition', on ? 'border-[1.5px] border-brand bg-brand-softer' : 'border border-line hover:bg-hover')}
            >
              <StageTile stage={s} size="xs" className="size-7 rounded-[9px]" />
              <span className="flex-1">{STAGES[s].label}</span>
              {on && <Icon icon={Tick02Icon} size={16} className="text-brand" />}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onPick('not-job', remember)}
        className="mt-3 flex w-full cursor-pointer items-center gap-2 rounded-xl bg-stage-soft px-2.5 py-2.5 text-small font-medium text-stage-ink hover:bg-sunken"
      >
        <Icon icon={CancelCircleIcon} size={18} className="text-stage-rejected" />
        Not a job email
      </button>
      <div className="mt-3 flex items-center gap-2.5 px-1">
        <span className="flex-1 text-caption text-ink-2">Apply to future emails from this sender</span>
        <Toggle checked={remember} onChange={setRemember} label="Apply to future emails from this sender" />
      </div>
    </div>
  );
}

interface EmailJobCardProps {
  data: JobsData;
  email: JobEmail;
  app: Application;
  company: Company;
  /** Small neutral tag next to the Jobs chip, e.g. "Demo data". */
  badge?: string;
  onViewApplication?: () => void;
  onChanged?: (message: string) => void;
}

/** Card injected above a tracked job email in Gmail's thread view. */
export function EmailJobCard({ data, email, app, company, badge, onViewApplication, onChanged }: EmailJobCardProps) {
  const [picked, setPicked] = useState(0);
  const [menu, setMenu] = useState(false);
  const proposed = proposedOf(data, app.id);
  const upcoming = upcomingEventOf(data, app.id);
  const thread = emailsOf(data, app.id);
  const position = thread.length - thread.findIndex((e) => e.id === email.id);
  const chosen = proposed[picked] ?? proposed[0];
  const short = (d: Date) => `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${fmtTime(d)}`;

  return (
    <section aria-label="Jobs for Gmail" className="relative flex flex-col gap-4 rounded-[20px] border border-line bg-surface px-5 pt-[18px] pb-3.5 font-sans text-ink shadow-md">
      <div className="flex items-center gap-3.5">
        <StageTile stage={email.stage} size="l" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-h3">
            {company.name} · {app.role}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StagePill stage={email.stage} />
            <span className="rounded-full border border-line-strong px-2.5 py-1 text-caption text-ink-2">{email.category}</span>
            <span className="text-caption text-ink-3">· {ordinal(Math.max(1, position))} email in this application</span>
          </div>
        </div>
        {badge && <span className="rounded-full bg-sunken px-2 py-1 text-caption text-ink-2">{badge}</span>}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft py-1 pr-2.5 pl-2 text-caption text-brand-ink">
          <Icon icon={Briefcase01Icon} size={14} className="text-brand" />
          Jobs
        </span>
      </div>

      {email.review && (
        <div className="flex flex-col gap-2.5 rounded-[14px] border border-brand/30 bg-brand-softer px-3.5 py-3">
          <p className="text-body">
            <span className="font-medium">Not sure about this one.</span> It looks like <span className="font-medium">{STAGES[email.review.stage].label}</span> (
            {Math.round(email.review.confidence * 100)}% sure), so nothing changed yet.
          </p>
          <p className="-mt-1.5 text-caption text-ink-3">If you confirm: {reviewEffect(data, email)}.</p>
          <ReviewActions email={email} onDone={onChanged} compact />
        </div>
      )}

      {(app.summary || email.snippet) && (
        <p className="flex gap-2.5 rounded-[14px] bg-canvas px-3.5 py-3 text-body">
          <Icon icon={AiMagicIcon} size={18} className="mt-0.5 shrink-0 text-brand" />
          {app.summary ?? email.snippet}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {chosen ? (
          <>
            <span className="text-small font-medium text-ink-2">Pick a time</span>
            {proposed.map((ev, i) => {
              const on = picked === i;
              const s = toDate(ev.start);
              return (
                <button
                  key={ev.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(i)}
                  className={cn('inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-small font-medium transition', on ? 'border-[1.5px] border-brand bg-brand-soft text-brand-ink' : 'border border-line-strong hover:bg-hover')}
                >
                  <Icon icon={on ? Tick02Icon : Calendar03Icon} size={16} className={on ? 'text-brand' : 'text-ink-3'} />
                  {s.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {fmtTime(s)}
                </button>
              );
            })}
            <span className="flex-1" />
            <Button variant="secondary" icon={Calendar03Icon} onClick={() => addEventToCalendar(data, chosen)}>
              Add to calendar
            </Button>
            <Button
              icon={SentIcon}
              onClick={() => {
                confirmSlot(data, chosen);
                onChanged?.('Slot booked · reply opened');
              }}
            >
              Reply with {short(toDate(chosen.start))}
            </Button>
          </>
        ) : (
          <>
            {upcoming && (
              <span className="inline-flex items-center gap-2 text-small text-ink-2">
                <Icon icon={Calendar03Icon} size={16} className="text-ink-3" />
                {upcoming.title} · {short(toDate(upcoming.start))}
              </span>
            )}
            <span className="flex-1" />
            {upcoming && (
              <Button variant="secondary" icon={Calendar03Icon} onClick={() => addEventToCalendar(data, upcoming)}>
                Add to calendar
              </Button>
            )}
            {app.contact && (
              <Button variant="secondary" icon={Mail01Icon} onClick={() => emailContact(data, app)}>
                Email {app.contact.name.split(' ')[0]}
              </Button>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-line pt-3 text-caption text-ink-3">
        <Icon icon={ShieldCheckIcon} size={14} />
        {app.pending ? 'Waiting for your check' : `Saved in Jobs · ${STAGES[app.stage].label}`}
        <span className="flex-1" />
        <button type="button" onClick={onViewApplication} className="inline-flex cursor-pointer items-center gap-1 text-small font-medium text-brand hover:gap-1.5">
          View application <Icon icon={ArrowRight02Icon} size={14} />
        </button>
        <span>·</span>
        <span className="relative">
          <button
            type="button"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
            className={cn('inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-small font-medium text-ink', menu ? 'bg-sunken' : 'hover:bg-hover')}
          >
            <Icon icon={PencilEdit02Icon} size={14} />
            Not right?
          </button>
          {menu && (
            <FixMenu
              current={email.stage}
              onPick={(s, remember) => {
                setMenu(false);
                actions.reclassifyEmail(email.id, s, remember);
                onChanged?.(s === 'not-job' ? 'Removed from Jobs' : `Moved to ${STAGES[s].label}`);
              }}
            />
          )}
        </span>
      </div>
    </section>
  );
}
