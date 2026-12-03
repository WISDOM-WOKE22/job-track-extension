import { useEffect, useRef, useState } from 'react';
import {
  AiMagicIcon,
  Archive02Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Award01Icon,
  Briefcase01Icon,
  Calendar03Icon,
  Cancel01Icon,
  Clock01Icon,
  Copy01Icon,
  Delete02Icon,
  Globe02Icon,
  HourglassIcon,
  LinkSquare02Icon,
  Location01Icon,
  Mail01Icon,
  Money03Icon,
  MoreHorizontalIcon,
  SentIcon,
  StarIcon,
  Tick02Icon,
  Video01Icon,
} from '@hugeicons/core-free-icons';
import { openEmailInGmail, openExternal, openGmailSearch } from '@/shared/links';
import { addEventToCalendar, askOtherTime, confirmSlot, emailContact } from '@/shared/replies';
import { STAGES } from '@/shared/stages';
import { actions, emailsOf, proposedOf, upcomingEventOf } from '@/shared/store';
import { fmtAgo, fmtDaysLeft, fmtListDate, fmtRange, fmtShortDate, toDate } from '@/shared/time';
import type { StageChange, StageKey } from '@/shared/types';
import { Avatar, Button, CompanyLogo, Icon, IconButton, IconTile, Menu, StagePill, StageTile, cn } from '@/ui';
import { ReviewActions } from './ReviewList';
import { useJobs } from './store';

const ORDER: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'onboarding'];
const LABEL: Record<string, string> = { applied: 'Applied', assessment: 'Assessment', interview: 'Interview', offer: 'Offer', onboarding: 'Hired' };
const MOVE_TARGETS: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'onboarding', 'rejected', 'outreach'];

/** Right-side drawer for one application: journey, next step, facts, contact, timeline. */
/** "Sorted by AI · 92% sure", "Keyword rules", "You". Older entries have no source. */
function describeChange(h: StageChange): string {
  if (h.by === 'you') return 'you';
  if (h.by === 'ai') return h.confidence !== undefined ? `AI, ${Math.round(h.confidence * 100)}% sure` : 'AI';
  if (h.by === 'rules') return 'keyword rules';
  return 'added';
}

export function ApplicationDrawer() {
  const { data, selectedId, visibleApps, company, closeApplication, openApplication, showToast, openEmailPreview } = useJobs();
  const [slot, setSlot] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const app = data.applications.find((a) => a.id === selectedId);

  useEffect(() => {
    setSlot(0);
    setShowAll(false);
    if (selectedId) panel.current?.focus();
  }, [selectedId]);

  if (!app) return null;
  const c = company(app);
  const emails = emailsOf(data, app.id);
  const proposed = proposedOf(data, app.id);
  const upcoming = upcomingEventOf(data, app.id);
  const index = visibleApps.findIndex((a) => a.id === app.id);
  const go = (dir: 1 | -1) => {
    if (!visibleApps.length) return;
    const next = visibleApps[(index + dir + visibleApps.length) % visibleApps.length];
    if (next) openApplication(next.id);
  };
  const reachedAt = (s: StageKey) => app.history.find((h) => h.stage === s)?.at;
  const rejected = app.stage === 'rejected';
  const reachedIdx = Math.max(0, ...app.history.map((h) => ORDER.indexOf(h.stage)));
  const currentIdx = rejected ? reachedIdx : Math.max(0, ORDER.indexOf(app.stage === 'outreach' ? 'applied' : app.stage));
  const chosen = proposed[slot] ?? proposed[0];
  const enteredStage = [...app.history].reverse().find((h) => h.stage === app.stage)?.at ?? app.updatedAt;

  const facts: { stage: StageKey; icon: typeof Money03Icon; k: string; v: string }[] = [
    ...(app.salary ? [{ stage: 'offer' as StageKey, icon: Money03Icon, k: 'Salary', v: app.salary }] : []),
    { stage: app.stage, icon: Clock01Icon, k: `In ${STAGES[app.stage].label.toLowerCase()}`, v: fmtAgo(toDate(enteredStage)) === 'now' ? 'Today' : fmtAgo(toDate(enteredStage)) },
    { stage: 'applied', icon: Mail01Icon, k: 'Emails', v: String(emails.length) },
  ];

  return (
    <div className="absolute inset-0 z-30 flex justify-end">
      <button type="button" aria-label="Close" onClick={closeApplication} className="absolute inset-0 cursor-default bg-scrim" />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label={`${c.name} application`}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeApplication();
          }
        }}
        className="relative m-2 flex w-[580px] flex-col overflow-hidden rounded-3xl bg-surface shadow-lg outline-none"
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Banner (scrolls with content so the logo can overlap it) */}
          <div className="relative h-28 shrink-0 overflow-hidden bg-brand-softer">
            <span className="absolute -top-16 right-[-40px] size-52 rounded-full bg-brand-soft" />
            <span className="absolute top-10 -left-14 size-36 rounded-full bg-brand-soft" />
            <div className="relative flex items-center gap-2 p-4">
              <IconButton icon={Cancel01Icon} label="Close" onClick={closeApplication} className="bg-surface shadow-sm" />
              <span className="flex-1" />
              {index >= 0 ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-surface p-0.5 text-caption text-ink-2 shadow-sm">
                  <IconButton icon={ArrowLeft01Icon} label="Previous application" size={28} onClick={() => go(-1)} />
                  <span className="px-1">
                    {index + 1} of {visibleApps.length}
                  </span>
                  <IconButton icon={ArrowRight01Icon} label="Next application" size={28} onClick={() => go(1)} />
                </span>
              ) : (
                app.pending && <span className="rounded-full bg-surface px-3 py-1.5 text-caption text-ink-2 shadow-sm">Not in your pipeline yet</span>
              )}
              <IconButton
                icon={StarIcon}
                label={app.starred ? 'Unstar' : 'Star'}
                onClick={() => actions.toggleStar(app.id)}
                className={cn('bg-surface shadow-sm', app.starred && 'text-stage-assessment')}
              />
              <Menu
                width={220}
                trigger={({ toggle }) => <IconButton icon={MoreHorizontalIcon} label="More" onClick={toggle} className="bg-surface shadow-sm" />}
                sections={[
                  {
                    title: 'Move to',
                    items: MOVE_TARGETS.filter((s) => s !== app.stage).map((s) => ({
                      label: STAGES[s].label,
                      lead: <StageTile stage={s} size="xs" />,
                      onSelect: () => {
                        actions.moveApplication(app.id, s);
                        showToast(`Moved to ${STAGES[s].label}`);
                      },
                    })),
                  },
                  {
                    items: [
                      {
                        label: app.archived ? 'Unarchive' : 'Archive',
                        icon: Archive02Icon,
                        onSelect: () => {
                          actions.archiveApplication(app.id, !app.archived);
                          showToast(app.archived ? 'Restored' : `${c.name} archived`);
                          if (!app.archived) closeApplication();
                        },
                      },
                      {
                        label: 'Delete',
                        icon: Delete02Icon,
                        danger: true,
                        onSelect: () => {
                          actions.deleteApplication(app.id);
                          closeApplication();
                          showToast(`${c.name} deleted`);
                        },
                      },
                    ],
                  },
                ]}
              />
            </div>
          </div>

          {/* Identity */}
          <div className="relative px-7">
            <CompanyLogo name={c.name} size={76} className="absolute -top-10 left-7 rounded-3xl border-4 border-surface shadow-md" />
            <div className="flex justify-end gap-2 pt-3">
              {app.link && (
                <Button variant="secondary" icon={LinkSquare02Icon} onClick={() => openExternal(app.link!)}>
                  Job post
                </Button>
              )}
              <Button
                variant="secondary"
                icon={Mail01Icon}
                onClick={() => (emails[0] ? openEmailInGmail(emails[0], data.settings.account?.email) : openGmailSearch(c.domain ? `from:${c.domain}` : `"${c.name}"`))}
              >
                Open thread
              </Button>
            </div>
            <div className="mt-2.5 flex items-center gap-2.5">
              <h2 className="truncate text-display">{c.name}</h2>
              <StagePill stage={app.stage} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-small text-ink-2">
              <span className="flex items-center gap-1.5"><Icon icon={Briefcase01Icon} size={16} className="text-ink-3" />{app.role}</span>
              <span className="flex items-center gap-1.5"><Icon icon={Location01Icon} size={16} className="text-ink-3" />{app.location}</span>
              {c.domain && <span className="flex items-center gap-1.5"><Icon icon={Globe02Icon} size={16} className="text-ink-3" />{c.domain}</span>}
            </div>
            {app.summary && (
              <p className="mt-3 flex gap-2 rounded-xl bg-canvas px-3 py-2.5 text-body text-ink-2">
                <Icon icon={AiMagicIcon} size={16} className="mt-0.5 shrink-0 text-brand" />
                {app.summary}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-5 px-7 pt-5 pb-7">
            {/* Journey */}
            <div className="flex items-start rounded-[20px] border border-line px-4 pt-4 pb-3.5">
              {ORDER.map((s, i) => {
                const showRejected = rejected && i === currentIdx + 1;
                const state = i < currentIdx || (i === currentIdx && rejected) ? 'done' : i === currentIdx ? 'current' : 'todo';
                const at = reachedAt(s);
                return (
                  <div key={s} className="contents">
                    <div className="flex w-16 flex-col items-center gap-1.5">
                      {showRejected ? (
                        <StageTile stage="rejected" size="m" />
                      ) : (
                        <StageTile
                          stage={s}
                          size="m"
                          icon={s === 'onboarding' ? Award01Icon : undefined}
                          tone={state === 'done' ? 'brand' : state === 'todo' ? 'muted' : 'inverse'}
                          className={cn(state === 'current' && 'text-brand ring-2 ring-brand')}
                        />
                      )}
                      <span className={cn('text-caption', state === 'todo' && !showRejected ? 'text-ink-3' : 'text-ink')}>{showRejected ? 'Rejected' : LABEL[s]}</span>
                      <span className={cn('text-caption', state === 'current' ? 'text-brand' : 'text-ink-3')}>
                        {showRejected ? fmtShortDate(toDate(reachedAt('rejected') ?? app.updatedAt)) : at ? fmtShortDate(toDate(at)) : '—'}
                      </span>
                    </div>
                    {i < ORDER.length - 1 && <span className={cn('mt-[21px] h-[3px] flex-1 rounded-full', i < currentIdx ? 'bg-brand' : 'bg-line')} />}
                  </div>
                );
              })}
            </div>

            {/* Next step: proposed slots → upcoming event → deadline */}
            {chosen ? (
              <div className="flex flex-col gap-3.5 rounded-[22px] border border-brand-soft bg-brand-softer p-[18px]">
                <div className="flex items-center gap-3.5">
                  <IconTile icon={Calendar03Icon} size="l" tone="solid" />
                  <div>
                    <p className="text-overline text-brand">PICK A TIME</p>
                    <p className="text-h3">{chosen.title}</p>
                    <p className="text-small text-ink-2">
                      {app.contact?.name ?? 'They'} offered {proposed.length} slot{proposed.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2.5">
                  {proposed.map((ev, i) => {
                    const on = slot === i;
                    const s = toDate(ev.start);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setSlot(i)}
                        className={cn('flex flex-1 cursor-pointer items-center gap-2.5 rounded-[14px] bg-surface px-3.5 py-2.5 text-left transition', on ? 'border-2 border-brand' : 'border border-line hover:border-line-strong')}
                      >
                        <span className="flex-1">
                          <span className="block text-caption text-ink-3">{s.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                          <span className="block text-h3">{s.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
                        </span>
                        {on ? (
                          <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand text-white">
                            <Icon icon={Tick02Icon} size={14} />
                          </span>
                        ) : (
                          <span className="size-[22px] rounded-full border-[1.5px] border-line-strong" />
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="l"
                    icon={SentIcon}
                    className="flex-1"
                    onClick={() => {
                      confirmSlot(data, chosen);
                      showToast('Slot booked · reply opened in Gmail');
                    }}
                  >
                    Confirm {toDate(chosen.start).toLocaleDateString(undefined, { weekday: 'long' })}
                  </Button>
                  <Button size="l" variant="secondary" onClick={() => askOtherTime(data, app)}>
                    Other time
                  </Button>
                </div>
              </div>
            ) : upcoming ? (
              <div className="flex items-center gap-3.5 rounded-[22px] border border-line p-4">
                <StageTile stage={upcoming.stage} size="l" />
                <div className="min-w-0 flex-1">
                  <p className="text-overline text-brand">UP NEXT</p>
                  <p className="truncate text-h3">{upcoming.title}</p>
                  <p className="text-small text-ink-2">
                    {fmtShortDate(toDate(upcoming.start))} · {fmtRange(toDate(upcoming.start), toDate(upcoming.end))}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  {upcoming.meetUrl && (
                    <Button icon={Video01Icon} onClick={() => openExternal(upcoming.meetUrl!)}>
                      Join
                    </Button>
                  )}
                  <Button variant="secondary" icon={Calendar03Icon} onClick={() => addEventToCalendar(data, upcoming)}>
                    Add to calendar
                  </Button>
                </div>
              </div>
            ) : null}
            {!chosen && app.deadline && app.deadline > new Date().toISOString() ? (
              <div className="flex items-center gap-3.5 rounded-[22px] border border-line p-4">
                <IconTile icon={HourglassIcon} size="l" tone="neutral" />
                <div className="flex-1">
                  <p className="text-overline text-brand">DEADLINE</p>
                  <p className="text-h3">{app.deadlineLabel ?? 'Due'}</p>
                  <p className="text-small text-ink-2">{fmtShortDate(toDate(app.deadline))}</p>
                </div>
                <span className="rounded-full bg-stage-soft px-2.5 py-1 text-caption text-stage-ink">{fmtDaysLeft(toDate(app.deadline))}</span>
              </div>
            ) : null}

            {/* Facts */}
            <section>
              <div className="mb-3 flex items-center gap-2">
                <Icon icon={AiMagicIcon} size={18} className="text-brand" />
                <h3 className="text-h3">At a glance</h3>
              </div>
              <div className="flex gap-2.5">
                {facts.map((f) => (
                  <div key={f.k} className="flex flex-1 flex-col gap-2 rounded-2xl border border-line p-3">
                    <StageTile stage={f.stage} icon={f.icon} size="s" />
                    <span className="text-caption text-ink-3">{f.k}</span>
                    <span className="text-body font-medium">{f.v}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Contact */}
            {app.contact && (
              <div className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
                <Avatar
                  initials={app.contact.name
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                  size={40}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{app.contact.name}</span>
                  <span className="block truncate text-caption text-ink-3">
                    {app.contact.title ? `${app.contact.title} · ` : ''}
                    {app.contact.email}
                  </span>
                </span>
                <IconButton icon={Mail01Icon} label="Email" className="bg-surface" size={32} onClick={() => emailContact(data, app)} />
                <IconButton
                  icon={Copy01Icon}
                  label="Copy email address"
                  className="bg-surface"
                  size={32}
                  onClick={() => {
                    void navigator.clipboard?.writeText(app.contact!.email).then(() => showToast('Email address copied'));
                  }}
                />
              </div>
            )}

            {/* Emails waiting for a check */}
            {emails
              .filter((e) => e.review)
              .map((e) => (
                <section key={e.id} className="flex flex-col gap-2.5 rounded-[18px] border border-brand/30 bg-brand-softer p-4">
                  <p className="text-small">
                    <span className="font-medium">Check this email:</span> “{e.subject}” looks like{' '}
                    <span className="font-medium">{STAGES[e.review!.stage].label}</span> ({Math.round(e.review!.confidence * 100)}% sure). Nothing changed yet.
                  </p>
                  <ReviewActions email={e} onDone={showToast} compact />
                </section>
              ))}

            {/* Why the stage is what it is */}
            <section>
              <h3 className="mb-3 text-h2">Stage history</h3>
              <ol className="flex flex-col gap-2">
                {[...app.history].reverse().map((h, i) => {
                  const source = data.emails.find((e) => e.id === h.emailId);
                  return (
                    <li key={`${h.stage}-${h.at}-${i}`} className="flex items-start gap-3">
                      <StageTile stage={h.stage} size="xs" className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-small">
                          <span className="font-medium">{STAGES[h.stage].label}</span>
                          <span className="text-ink-3"> · {describeChange(h)}</span>
                        </p>
                        {source && (
                          <button type="button" onClick={() => openEmailPreview(source.id)} className="block max-w-full cursor-pointer truncate text-caption text-ink-3 hover:text-brand hover:underline">
                            from “{source.subject}”
                          </button>
                        )}
                      </div>
                      <span className="shrink-0 text-caption text-ink-3">{fmtShortDate(toDate(h.at))}</span>
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* Timeline */}
            <section>
              <div className="mb-3 flex items-center">
                <h3 className="text-h2">Timeline</h3>
                <span className="flex-1" />
                {emails.length > 4 && (
                  <button type="button" onClick={() => setShowAll((v) => !v)} className="cursor-pointer text-small font-medium text-brand">
                    {showAll ? 'Show less' : `See all ${emails.length}`}
                  </button>
                )}
              </div>
              {emails.length === 0 && <p className="text-small text-ink-3">No emails linked yet. Open an email in Gmail and choose “Track this email”.</p>}
              <ol>
                {(showAll ? emails : emails.slice(0, 4)).map((e, i, list) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => openEmailPreview(e.id)} className="flex w-full cursor-pointer gap-3.5 text-left">
                      <div className="flex flex-col items-center gap-1">
                        <StageTile stage={e.stage} size="s" />
                        {i < list.length - 1 && <span className="w-0.5 flex-1 bg-line" />}
                      </div>
                      <div className="min-w-0 flex-1 pt-1 pb-4">
                        <div className="flex gap-2">
                          <span className="truncate text-body font-medium hover:underline">{e.subject}</span>
                          <span className="flex-1" />
                          <span className="shrink-0 text-caption text-ink-3">{fmtListDate(toDate(e.date))}</span>
                        </div>
                        <p className="text-small text-ink-2">{e.snippet}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </aside>
    </div>
  );
}
