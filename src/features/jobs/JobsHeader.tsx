import { useState } from 'react';
import { Cancel01Icon, KanbanIcon, LayoutListIcon, PlusSignIcon, Search01Icon, SparklesIcon } from '@hugeicons/core-free-icons';
import { activeApps, needsAction } from '@/shared/store';
import { now } from '@/shared/time';
import { Button, Icon, IconButton, SegmentedControl } from '@/ui';
import { useJobs, type JobsView } from './store';

function greeting() {
  const h = now().getHours();
  return h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
}

export function JobsHeader({ onClose, demo }: { onClose?: () => void; demo?: boolean }) {
  const { view, setView, query, setQuery, openAddJob, data } = useJobs();
  const [searching, setSearching] = useState(false);

  const apps = activeApps(data);
  const emails = data.emails.filter((e) => !e.archived).length;
  const action = apps.filter((a) => needsAction(data, a)).length;

  const copy: Record<JobsView, { overline: string; title: string }> = {
    board: {
      overline: now().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }),
      title: action ? `${greeting()}, Alex · ${action} need${action === 1 ? 's' : ''} you` : `${greeting()}, Alex`,
    },
    list: { overline: `${emails} emails · ${apps.length} applications`, title: 'Every job email, sorted' },
  };
  const c = copy[view];
  const showSearch = searching || query.length > 0;
  const stopSearch = () => {
    setQuery('');
    setSearching(false);
  };

  return (
    <header className="flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-overline text-brand uppercase">
          <Icon icon={SparklesIcon} size={14} />
          {c.overline}
          {demo && <span className="ml-1.5 rounded-full bg-sunken px-2 py-0.5 text-caption tracking-normal text-ink-2 normal-case">Demo data</span>}
        </p>
        <h1 className="mt-1.5 truncate text-display">{c.title}</h1>
      </div>
      <SegmentedControl<JobsView>
        value={view}
        onChange={setView}
        options={[
          { value: 'board', label: 'Board', icon: KanbanIcon },
          { value: 'list', label: 'List', icon: LayoutListIcon },
        ]}
      />
      {showSearch ? (
        <label className="flex h-10 w-64 items-center gap-2 rounded-full border border-brand bg-surface px-3 ring-[3px] ring-brand-soft">
          <Icon icon={Search01Icon} size={18} className="text-ink-3" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                stopSearch();
              }
            }}
            onBlur={() => !query && setSearching(false)}
            placeholder="Search company, role, person"
            className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={stopSearch} className="cursor-pointer text-ink-3 hover:text-ink">
              <Icon icon={Cancel01Icon} size={16} />
            </button>
          )}
        </label>
      ) : (
        <IconButton icon={Search01Icon} label="Search jobs" size={40} className="border border-line-strong" onClick={() => setSearching(true)} />
      )}
      <Button icon={PlusSignIcon} onClick={() => openAddJob()}>
        Add job
      </Button>
      {onClose && <IconButton icon={Cancel01Icon} label="Close Jobs (Esc)" onClick={onClose} size={40} className="bg-sunken" />}
    </header>
  );
}
