import { useEffect, useState } from 'react';
import { ArrowDown01Icon, ArrowRight01Icon, Briefcase01Icon, HelpCircleIcon } from '@hugeicons/core-free-icons';
import { SIDEBAR_STAGES, STAGES } from '@/shared/stages';
import { activeApps, needsAction, reviewQueue, stageCounts, useJobsData } from '@/shared/store';
import type { StageKey } from '@/shared/types';
import { Icon, cn } from '@/ui';

const STORAGE_KEY = 'jobsNavExpanded';

interface JobsSidebarProps {
  /** Which row is highlighted (Gmail's selected pill). */
  active?: 'all' | 'review' | StageKey;
  onSelect?: (key: 'all' | 'review' | StageKey) => void;
  /** Gmail's nav is collapsed: icon only, like Gmail's own rows. */
  compact?: boolean;
}

/** Remember expanded/collapsed between visits (extension storage when available). */
function useExpanded(): [boolean, (v: boolean) => void] {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    browser?.storage?.local
      .get(STORAGE_KEY)
      .then((r) => setExpanded(Boolean(r[STORAGE_KEY])))
      .catch(() => {});
  }, []);
  const set = (v: boolean) => {
    setExpanded(v);
    browser?.storage?.local.set({ [STORAGE_KEY]: v }).catch(() => {});
  };
  return [expanded, set];
}

/** Mirrors Gmail's native nav rows: 32px tall, pill rounded on the right, 14px text. */
const rowClass = (selected: boolean) =>
  cn(
    'group relative flex h-8 w-full cursor-pointer items-center rounded-r-2xl pr-3 text-left font-gmail text-sm text-gmail-ink transition-colors',
    selected ? 'bg-gmail-selected font-bold' : 'hover:bg-gmail-hover',
  );

/**
 * "Jobs" as a native-looking Gmail nav row, placed right after Inbox.
 * The arrow expands the stage sub-list, the same way Gmail nests labels.
 */
export function JobsSidebar({ active, onSelect, compact }: JobsSidebarProps) {
  const [expanded, setExpanded] = useExpanded();
  const data = useJobsData();
  const COUNTS = data ? stageCounts(data) : ({} as Record<StageKey, number>);
  // The number next to Jobs = applications that need you (like Gmail's unread count).
  const REVIEW = data ? reviewQueue(data).length : 0;
  // …plus emails the AI wants you to check.
  const TOTAL_NEW = data ? activeApps(data).filter((a) => needsAction(data, a)).length + REVIEW : 0;

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => onSelect?.('all')}
        aria-label="Jobs"
        title="Jobs"
        className={cn(rowClass(active === 'all'), 'w-14 justify-center rounded-2xl pr-0')}
      >
        <Icon icon={Briefcase01Icon} size={20} className="text-gmail-ink-2" />
        {TOTAL_NEW > 0 && <span className="absolute top-1 right-2.5 size-2 rounded-full bg-brand" />}
      </button>
    );
  }

  return (
    <nav aria-label="Jobs" className="pr-4">
      <div className={rowClass(active === 'all')}>
        {/* Expand / collapse arrow, just left of the icon like Gmail's nested labels */}
        <button
          type="button"
          aria-label={expanded ? 'Collapse Jobs' : 'Expand Jobs'}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="absolute left-1 z-10 inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-gmail-ink-2 opacity-70 hover:bg-gmail-hover hover:opacity-100"
        >
          <Icon icon={expanded ? ArrowDown01Icon : ArrowRight01Icon} size={14} />
        </button>
        <button type="button" onClick={() => onSelect?.('all')} className="flex h-full flex-1 cursor-pointer items-center gap-[18px] pl-[26px] text-left">
          <Icon icon={Briefcase01Icon} size={20} className="text-gmail-ink-2" />
          <span className="flex-1 truncate">Jobs</span>
          {TOTAL_NEW > 0 && <span className={cn('text-xs', active === 'all' ? 'font-bold' : 'font-medium')}>{TOTAL_NEW}</span>}
        </button>
      </div>

      {expanded && (
        <ul className="pb-1">
          {REVIEW > 0 && (
            <li>
              <button type="button" onClick={() => onSelect?.('review')} className={cn(rowClass(active === 'review'), 'gap-3.5 pl-11')}>
                <Icon icon={HelpCircleIcon} size={18} className="text-brand" />
                <span className="flex-1 truncate">Needs review</span>
                <span className="text-xs font-bold">{REVIEW}</span>
              </button>
            </li>
          )}
          {SIDEBAR_STAGES.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => onSelect?.(s)} className={cn(rowClass(active === s), 'gap-3.5 pl-11')}>
                <Icon icon={STAGES[s].icon} size={18} className={STAGES[s].text} />
                <span className="flex-1 truncate">{s === 'offer' ? 'Offers' : s === 'alert' ? 'Job alerts' : STAGES[s].label}</span>
                {(COUNTS[s] ?? 0) > 0 && <span className="text-xs text-gmail-ink-2">{COUNTS[s]}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
