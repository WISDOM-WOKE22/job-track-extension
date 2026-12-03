import { useEffect, useLayoutEffect, useState } from 'react';
import { EmailCardForThread, type OpenThread } from '@/features/email-card/EmailCardForThread';
import { JobsApp } from '@/features/jobs/JobsApp';
import { JobsSidebar } from '@/features/jobs/JobsSidebar';
import { JobsProvider } from '@/features/jobs/store';
import { bridge, useBridge } from './bridge';
import { findNav, mainPanelRect } from './dom';

/** "Jobs" row in Gmail's left rail. Collapses to an icon when Gmail's nav is collapsed. */
export function SidebarIsland() {
  const { open, view, filter } = useBridge();
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const nav = findNav();
    if (!nav) return;
    const ro = new ResizeObserver(() => setCompact(nav.getBoundingClientRect().width < 140));
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  const active = !open ? undefined : view === 'list' && filter !== 'all' && filter !== 'action' ? filter : 'all';
  return (
    <div className={compact ? 'pl-2' : ''}>
      <JobsSidebar compact={compact} active={active} onSelect={(key) => (key === 'all' ? bridge.openJobs('board') : bridge.openJobs('list', null, key))} />
    </div>
  );
}

/** Full Jobs page, laid over Gmail's main panel while open. */
export function JobsOverlay() {
  const { open, view, selectedId, filter, nonce } = useBridge();
  const [rect, setRect] = useState(mainPanelRect);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => setRect(mainPanelRect());
    update();
    window.addEventListener('resize', update);
    const ro = new ResizeObserver(update);
    const nav = findNav();
    if (nav) ro.observe(nav);
    return () => {
      window.removeEventListener('resize', update);
      ro.disconnect();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      style={{ position: 'fixed', left: rect.left, top: rect.top, width: rect.width, height: rect.height, zIndex: 900 }}
      className="font-sans text-ink"
      onKeyDown={(e) => e.key === 'Escape' && bridge.close()}
    >
      <JobsProvider key={nonce} initialView={view} initialSelected={selectedId} initialFilter={filter}>
        <JobsApp onClose={() => bridge.close()} />
      </JobsProvider>
    </div>
  );
}

/** Card (or "Track this email" bar) under the subject of the open email. */
export function EmailCardIsland({ thread }: { thread: OpenThread }) {
  return (
    <div className="py-2 pr-4">
      <EmailCardForThread thread={thread} onViewApplication={(id) => bridge.openJobs('board', id)} />
    </div>
  );
}
