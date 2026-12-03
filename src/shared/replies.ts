/** Ready-to-send replies and calendar links built from stored data (no AI, no extra permissions). */
import { calendarUrl, openCompose, openExternal } from './links';
import { actions, companyOf, emailsOf } from './store';
import { fmtTime, toDate } from './time';
import type { Application, CalendarEvent, JobsData } from './types';

const firstName = (name?: string) => name?.split(/\s+/)[0] ?? 'there';
const dayLabel = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

function replySubject(d: JobsData, app: Application) {
  const subject = emailsOf(d, app.id)[0]?.subject;
  return subject ? `Re: ${subject.replace(/^re:\s*/i, '')}` : `${companyOf(d, app).name} · ${app.role}`;
}

/** Book a proposed slot and open a pre-written confirmation in Gmail. */
export function confirmSlot(d: JobsData, ev: CalendarEvent) {
  const app = d.applications.find((a) => a.id === ev.applicationId);
  actions.pickSlot(ev.id);
  if (!app) return;
  const s = toDate(ev.start);
  openCompose({
    to: app.contact?.email,
    subject: replySubject(d, app),
    body: `Hi ${firstName(app.contact?.name)},\n\n${dayLabel(s)} at ${fmtTime(s)} works great for me. Looking forward to it!\n\nBest,\nAlex`,
  });
}

/** Ask for a different time. */
export function askOtherTime(d: JobsData, app: Application) {
  openCompose({
    to: app.contact?.email,
    subject: replySubject(d, app),
    body: `Hi ${firstName(app.contact?.name)},\n\nThank you for the invite! Unfortunately those times don't work for me. Would any of these work instead?\n\n- \n- \n\nBest,\nAlex`,
  });
}

/** Blank reply to the application's contact. */
export function emailContact(d: JobsData, app: Application) {
  openCompose({ to: app.contact?.email, subject: replySubject(d, app), body: `Hi ${firstName(app.contact?.name)},\n\n` });
}

export function addEventToCalendar(d: JobsData, ev: CalendarEvent) {
  const app = d.applications.find((a) => a.id === ev.applicationId);
  openExternal(
    calendarUrl({
      title: ev.title,
      start: toDate(ev.start),
      end: toDate(ev.end),
      details: app ? `${companyOf(d, app).name} · ${app.role}${app.contact ? `\nContact: ${app.contact.name} <${app.contact.email}>` : ''}` : undefined,
    }),
  );
}
