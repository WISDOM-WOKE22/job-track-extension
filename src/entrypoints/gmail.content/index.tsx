import type { StageFilter } from '@/features/jobs/store';
import { bridge } from '@/gmail/bridge';
import { currentThreadId, findEmailCardSlot, findOpenThreadSender, findOpenThreadSubject, findSidebarSlot, legacyThreadId } from '@/gmail/dom';
import { createIsland, insertAt, setIslandTheme, type Island } from '@/gmail/island';
import { watchGmailTheme } from '@/gmail/theme';
import { EmailCardIsland, JobsOverlay, SidebarIsland } from '@/gmail/islands';

/**
 * Gmail content script: places our UI into Gmail itself.
 *  1. "Jobs" row in the left sidebar, right after Inbox.
 *  2. Jobs page over Gmail's main panel (opened from the sidebar, an email card or the popup).
 *  3. Jobs card (tracked email) or "Track this email" bar under the subject of the open email.
 *
 * Gmail re-renders constantly, so a MutationObserver re-checks each spot (batched per frame)
 * and re-attaches anything Gmail removed. Everything is idempotent.
 */
export default defineContentScript({
  matches: ['https://mail.google.com/*'],
  cssInjectionMode: 'manual', // styles are injected into each island's shadow root
  main(ctx) {
    // Match Gmail's theme (light / dark / picture themes), and keep matching when it changes.
    const stopTheme = watchGmailTheme(setIslandTheme);

    const overlay = createIsland('jobs-for-gmail-page');
    document.body.appendChild(overlay.host);
    overlay.root.render(<JobsOverlay />);

    let sidebar: Island | null = null;
    let card: Island | null = null;
    let cardKey: string | null = null;

    const sync = () => {
      // 1 · Sidebar block
      if (!sidebar?.host.isConnected) {
        const slot = findSidebarSlot();
        if (slot) {
          sidebar?.destroy();
          sidebar = createIsland('jobs-for-gmail-sidebar');
          insertAt(sidebar.host, slot);
          sidebar.root.render(<SidebarIsland />);
        }
      }

      // 3 · Email card follows whichever thread is open
      const subject = findOpenThreadSubject();
      const key = subject ? `${currentThreadId() ?? ''}|${subject.textContent ?? ''}` : null;
      if (!subject) {
        card?.destroy();
        card = null;
        cardKey = null;
      } else if (key !== cardKey || !card?.host.isConnected) {
        const slot = findEmailCardSlot(subject);
        if (slot) {
          card?.destroy();
          card = createIsland('jobs-for-gmail-email-card');
          insertAt(card.host, slot);
          card.root.render(
            <EmailCardIsland
              thread={{
                subject: subject.textContent?.trim() ?? '',
                legacyThreadId: legacyThreadId(subject),
                webThreadId: currentThreadId(),
                sender: findOpenThreadSender(subject) ?? undefined,
              }}
            />,
          );
          cardKey = key;
        }
      }
    };

    let queued = false;
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        sync();
      });
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });

    // Navigating anywhere in Gmail (another label, an email…) closes the Jobs page.
    const onHashChange = () => {
      bridge.close();
      schedule();
    };
    window.addEventListener('hashchange', onHashChange);
    schedule();

    // "Open Jobs in Gmail" from the popup: it leaves a request in storage for this tab to pick up.
    const PENDING = 'jobs.pendingOpen';
    const consumePending = async () => {
      const r = await browser.storage.local.get(PENDING);
      const req = r[PENDING] as { view?: 'board' | 'list'; selectedId?: string; filter?: StageFilter; at: number } | undefined;
      if (!req || Date.now() - req.at > 30_000) return;
      await browser.storage.local.remove(PENDING);
      bridge.openJobs(req.view ?? 'board', req.selectedId ?? null, req.filter ?? 'all');
    };
    const onStorage = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && PENDING in changes && document.visibilityState === 'visible') void consumePending();
    };
    browser.storage.onChanged.addListener(onStorage);
    void consumePending();

    ctx.onInvalidated(() => {
      stopTheme();
      observer.disconnect();
      window.removeEventListener('hashchange', onHashChange);
      browser.storage.onChanged.removeListener(onStorage);
      sidebar?.destroy();
      card?.destroy();
      overlay.destroy();
    });
  },
});
