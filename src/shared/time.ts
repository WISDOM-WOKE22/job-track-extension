/** Small date helpers (no dependency needed for what the UI does). */

const DAY = 24 * 60 * 60 * 1000;

export const now = () => new Date();
export const iso = (d: Date) => d.toISOString();
export const toDate = (s: string) => new Date(s);

export function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function atTime(d: Date, hours: number, minutes = 0) {
  const r = new Date(d);
  r.setHours(hours, minutes, 0, 0);
  return r;
}

export function startOfDay(d: Date) {
  return atTime(d, 0);
}

/** Monday of the week containing `d`. */
export function startOfWeek(d: Date) {
  const r = startOfDay(d);
  const dow = (r.getDay() + 6) % 7; // Mon = 0
  return addDays(r, -dow);
}

export function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function isWeekend(d: Date) {
  return d.getDay() === 0 || d.getDay() === 6;
}

/** Next weekday on or after `d + n` working days. */
export function addWorkdays(d: Date, n: number) {
  let r = new Date(d);
  let left = n;
  while (left > 0) {
    r = addDays(r, 1);
    if (!isWeekend(r)) left--;
  }
  while (isWeekend(r)) r = addDays(r, 1);
  return r;
}

/** Decimal hours since midnight (14.5 = 2:30 PM). */
export const hoursOf = (d: Date) => d.getHours() + d.getMinutes() / 60;

export function fmtTime(d: Date) {
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "2:00 – 2:45 PM" style range. */
export function fmtRange(a: Date, b: Date) {
  return `${fmtTime(a)} – ${fmtTime(b)}`;
}

export function fmtDay(d: Date) {
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function fmtShortDate(d: Date) {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Gmail-style list date: time today, "Yesterday", else "Oct 21". */
export function fmtListDate(d: Date, ref = now()) {
  if (isSameDay(d, ref)) return fmtTime(d);
  if (isSameDay(d, addDays(ref, -1))) return 'Yesterday';
  return fmtShortDate(d);
}

/** Compact relative age: "now", "2h", "3d", "1w", or a date. */
export function fmtAgo(d: Date, ref = now()) {
  const ms = ref.getTime() - d.getTime();
  if (ms < 60 * 60 * 1000) return 'now';
  if (ms < DAY) return `${Math.floor(ms / (60 * 60 * 1000))}h`;
  if (ms < 7 * DAY) return `${Math.floor(ms / DAY)}d`;
  if (ms < 28 * DAY) return `${Math.floor(ms / (7 * DAY))}w`;
  return fmtShortDate(d);
}

/** "in 2 days" / "today" / "2 days ago" for deadlines. */
export function fmtDaysLeft(d: Date, ref = now()) {
  const days = Math.round((startOfDay(d).getTime() - startOfDay(ref).getTime()) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 1) return `${days} days`;
  return `${-days}d overdue`;
}

/** "in 1h 20m" until a future time. */
export function fmtUntil(d: Date, ref = now()) {
  const mins = Math.max(0, Math.round((d.getTime() - ref.getTime()) / 60000));
  if (mins < 60) return `in ${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m ? `in ${h}h ${m}m` : `in ${h}h`;
  return `in ${Math.round(h / 24)}d`;
}

export function weekNumber(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / DAY + 1) / 7);
}
