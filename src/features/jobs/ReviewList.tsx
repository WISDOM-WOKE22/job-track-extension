import { Archive02Icon, PencilEdit02Icon, Tick02Icon, ViewIcon } from '@hugeicons/core-free-icons';
import { STAGES } from '@/shared/stages';
import { actions, companyOf, emailsOf, reviewQueue } from '@/shared/store';
import { fmtListDate, toDate } from '@/shared/time';
import type { JobEmail, JobsData, StageKey } from '@/shared/types';
import { Button, CompanyLogo, Icon, Menu, StagePill, StageTile, cn } from '@/ui';
import { useJobs } from './store';

const MOVE_TARGETS: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'onboarding', 'outreach'];

/** What confirming would change, in plain words. */
export function reviewEffect(d: JobsData, email: JobEmail): string {
  const app = d.applications.find((a) => a.id === email.applicationId);
  const suggested = email.review?.stage;
  if (!app || !suggested) return '';
  const company = companyOf(d, app).name;
  if (app.pending) return `Adds ${company} to your pipeline as ${STAGES[suggested].label}`;
  const newest = emailsOf(d, app.id)[0]?.id === email.id;
  if (!newest) return `Adds this email to ${company}; its stage stays ${STAGES[app.stage].label} (there's a newer email)`;
  if (app.stage === suggested) return `Keeps ${company} in ${STAGES[app.stage].label}`;
  return `Moves ${company} from ${STAGES[app.stage].label} to ${STAGES[suggested].label}`;
}

/** Confirm / change / reject buttons for one email under review. Used in the list and on the Gmail email card. */
export function ReviewActions({ email, onDone, compact }: { email: JobEmail; onDone?: (msg: string) => void; compact?: boolean }) {
  const suggested = email.review?.stage;
  if (!suggested) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size={compact ? 'm' : undefined}
        icon={Tick02Icon}
        onClick={() => {
          actions.confirmReview(email.id);
          onDone?.(`Confirmed: ${STAGES[suggested].label}`);
        }}
      >
        Yes, {STAGES[suggested].label}
      </Button>
      <Menu
        width={210}
        trigger={({ toggle }) => (
          <Button size={compact ? 'm' : undefined} variant="secondary" icon={PencilEdit02Icon} onClick={toggle}>
            It's something else
          </Button>
        )}
        sections={[
          {
            title: 'This email is',
            items: MOVE_TARGETS.filter((s) => s !== suggested).map((s) => ({
              label: STAGES[s].label,
              lead: <StageTile stage={s} size="xs" />,
              onSelect: () => {
                actions.confirmReview(email.id, s);
                onDone?.(`Saved as ${STAGES[s].label}`);
              },
            })),
          },
          {
            items: [
              {
                label: 'Not a job email',
                icon: Archive02Icon,
                danger: true,
                onSelect: () => {
                  actions.reclassifyEmail(email.id, 'not-job', false);
                  onDone?.('Removed from Jobs');
                },
              },
            ],
          },
        ]}
      />
    </div>
  );
}

/** "Needs review": emails the AI wasn't sure about. Nothing changed for them yet. */
export function ReviewList() {
  const { data, showToast, openEmailPreview } = useJobs();
  const queue = reviewQueue(data);

  if (!queue.length) {
    return (
      <div className="flex flex-col items-center gap-2 p-12 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Icon icon={Tick02Icon} size={24} />
        </span>
        <p className="text-h3">Nothing to check</p>
        <p className="max-w-[46ch] text-small text-ink-3">When the AI isn't sure how to sort an email, it waits here instead of changing your pipeline.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <p className="border-b border-line bg-canvas px-5 py-3 text-small text-ink-2">
        The AI wasn't sure about {queue.length === 1 ? 'this email' : `these ${queue.length} emails`}, so nothing changed yet. Confirm or correct each one.
      </p>
      {queue.map((e) => {
        const app = data.applications.find((a) => a.id === e.applicationId);
        const company = app ? companyOf(data, app).name : e.from;
        const pct = Math.round((e.review?.confidence ?? 0) * 100);
        return (
          <article key={e.id} className="flex gap-4 border-b border-line px-5 py-4">
            <CompanyLogo name={company} size={40} />
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <div className="flex items-baseline gap-2">
                <span className="truncate text-body font-medium">{e.subject}</span>
                <span className="flex-1" />
                <span className="shrink-0 text-caption text-ink-3">{fmtListDate(toDate(e.date))}</span>
              </div>
              <p className="-mt-1.5 truncate text-small text-ink-3">
                {e.from} · {e.snippet}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-small text-ink-2">
                <span>Looks like</span>
                {e.review && <StagePill stage={e.review.stage} />}
                <span>
                  at <span className="font-medium text-ink">{company}</span>
                  {app && app.role !== 'Role not detected' ? ` · ${app.role}` : ''}
                </span>
                <span className={cn('rounded-full px-2 py-0.5 text-caption', pct < 40 ? 'bg-stage-soft text-stage-rejected' : 'bg-stage-soft text-stage-ink')}>{pct}% sure</span>
              </div>
              <p className="text-caption text-ink-3">If you confirm: {reviewEffect(data, e)}.</p>
              <div className="flex flex-wrap items-center gap-2">
                <ReviewActions email={e} onDone={showToast} />
                <span className="flex-1" />
                <button type="button" onClick={() => openEmailPreview(e.id)} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-small text-ink-2 hover:bg-hover">
                  <Icon icon={ViewIcon} size={16} /> Read email
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
