/**
 * Real actions without extra Google permissions:
 *  - Gmail compose / search via URLs,
 *  - Google Calendar "add event" via its template URL.
 */

const GMAIL = 'https://mail.google.com/mail/u/0/';

export const isInGmail = () => typeof location !== 'undefined' && location.hostname === 'mail.google.com';

export function composeUrl({ to, subject, body }: { to?: string; subject?: string; body?: string }) {
  const p = new URLSearchParams({ view: 'cm', fs: '1' });
  if (to) p.set('to', to);
  if (subject) p.set('su', subject);
  if (body) p.set('body', body);
  return `${GMAIL}?${p.toString()}`;
}

export function gmailSearchHash(query: string) {
  return `#search/${encodeURIComponent(query)}`;
}

/** Calendar dates in the compact UTC form Google expects: 20261028T140000Z. */
const gcalDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function calendarUrl({ title, start, end, details }: { title: string; start: Date; end: Date; details?: string }) {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${gcalDate(start)}/${gcalDate(end)}` });
  if (details) p.set('details', details);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function openExternal(url: string) {
  window.open(url, '_blank', 'noopener');
}

/** Show a Gmail search: in place when we're inside Gmail, in a new tab otherwise. */
export function openGmailSearch(query: string) {
  if (isInGmail()) location.hash = gmailSearchHash(query);
  else openExternal(GMAIL + gmailSearchHash(query));
}

export function openCompose(args: { to?: string; subject?: string; body?: string }) {
  openExternal(composeUrl(args));
}

/* ---------------------------------------------------------------- open a specific email */

export interface EmailRef {
  subject: string;
  threadId?: string;
  webThreadId?: string;
  messageId?: string;
}

/** Gmail URL fragment for one email, most precise id first. */
export function emailHash(e: EmailRef): string {
  if (e.threadId) return `#all/${e.threadId}`; // Gmail web accepts API (hex) thread ids and redirects
  if (e.webThreadId) return `#all/${e.webThreadId}`;
  if (e.messageId) return gmailSearchHash(`rfc822msgid:${e.messageId}`);
  return gmailSearchHash(`subject:"${e.subject}"`);
}

/** Full URL; `account` picks the right Gmail when several are signed in. */
export function emailUrl(e: EmailRef, account?: string) {
  const base = account ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(account)}` : GMAIL;
  return base + emailHash(e);
}

/** Open the exact email: navigate in place inside Gmail, or a new tab elsewhere. */
export function openEmailInGmail(e: EmailRef, account?: string) {
  if (isInGmail()) location.hash = emailHash(e);
  else openExternal(emailUrl(e, account));
}
