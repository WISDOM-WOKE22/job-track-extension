/**
 * Where things live in Gmail's DOM.
 *
 * Gmail's markup is obfuscated and changes without notice, so every lookup:
 *  - prefers ARIA roles and hrefs over class names,
 *  - falls back gracefully (returns null instead of throwing),
 *  - is re-run on every DOM change, so a miss just means "try again later".
 * InboxSDK replaces this file later; keep all Gmail selectors here so that swap is one place.
 */

export function findNav(): HTMLElement | null {
  return document.querySelector<HTMLElement>('div[role="navigation"]');
}

/** Insert point for the Jobs row: directly after Gmail's Inbox row. */
export function findSidebarSlot(): { parent: Element; before: Node | null } | null {
  const nav = findNav();
  const inbox = nav?.querySelector('a[href$="#inbox"]');
  if (!nav || !inbox) return null;
  // ".aim" is Gmail's nav-row wrapper; otherwise climb until we reach the element whose parent is the row list.
  let row: Element | null = inbox.closest('.aim');
  if (!row) {
    row = inbox;
    while (row.parentElement && row.parentElement !== nav && row.parentElement.children.length < 3) row = row.parentElement;
  }
  return row.parentElement ? { parent: row.parentElement, before: row.nextSibling } : null;
}

/** The visible subject heading of an open thread, if any. */
export function findOpenThreadSubject(): HTMLElement | null {
  const subjects = document.querySelectorAll<HTMLElement>('h2.hP, h2[data-thread-perm-id]');
  for (const s of subjects) if (s.offsetParent !== null) return s;
  return null;
}

/** Sender of the open thread's first message (Gmail marks it with an `email` attribute). */
export function findOpenThreadSender(subject: HTMLElement): { name: string; email: string } | null {
  const scope = subject.closest('[role="main"]') ?? document;
  const el = scope.querySelector<HTMLElement>('span[email].gD, span.gD[email], h3 span[email]');
  const email = el?.getAttribute('email');
  return email ? { name: el?.getAttribute('name') || el?.textContent?.trim() || email, email } : null;
}

/**
 * Gmail's internal thread id for the open email (hex, identical to the Gmail API's threadId).
 * Gmail exposes it on the subject heading; older layouts on message containers.
 */
export function legacyThreadId(subject: HTMLElement): string | undefined {
  const fromSubject = subject.getAttribute('data-legacy-thread-id');
  if (fromSubject) return fromSubject;
  const scope = subject.closest('[role="main"]') ?? document;
  return scope.querySelector('[data-legacy-thread-id]')?.getAttribute('data-legacy-thread-id') ?? undefined;
}

/** Gmail's web id for the open thread, taken from the URL (#inbox/FMfcg…). */
export function currentThreadId(): string | undefined {
  const last = location.hash.split('/').pop();
  return last && last.length > 10 && !last.includes('?') ? last : undefined;
}

/** Where the email card goes: directly under the subject row. */
export function findEmailCardSlot(subject: HTMLElement): { parent: Element; before: Node | null } | null {
  const row = subject.closest('.ha') ?? subject.parentElement;
  if (!row?.parentElement) return null;
  return { parent: row.parentElement, before: row.nextSibling };
}

/** Screen rect of Gmail's main panel (right of the nav, under the top bar). */
export function mainPanelRect(): { left: number; top: number; width: number; height: number } {
  const nav = findNav()?.getBoundingClientRect();
  const banner = document.querySelector('header[role="banner"]')?.getBoundingClientRect();
  const main = document.querySelector('div[role="main"]')?.getBoundingClientRect();
  const left = Math.round(nav && nav.width > 0 ? nav.right : 256);
  const top = Math.round(banner && banner.height > 0 ? banner.bottom : 64);
  const right = Math.round(main && main.width > 0 ? main.right : window.innerWidth - 16);
  const bottom = window.innerHeight - 16;
  return { left, top, width: Math.max(480, right - left), height: Math.max(320, bottom - top) };
}
