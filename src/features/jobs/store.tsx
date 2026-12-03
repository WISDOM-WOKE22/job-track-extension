import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { PROGRESS, activeApps, companyOf, emailsOf, needsAction, useJobsData } from '@/shared/store';
import type { Application, Company, JobsData, StageKey } from '@/shared/types';

export type JobsView = 'board' | 'list';
export type StageFilter = 'all' | 'action' | 'review' | StageKey;
export type SortKey = 'activity' | 'company' | 'progress';

interface JobsUI {
  data: JobsData;
  view: JobsView;
  setView: (v: JobsView) => void;
  selectedId: string | null;
  openApplication: (id: string) => void;
  closeApplication: () => void;
  query: string;
  setQuery: (q: string) => void;
  stageFilter: StageFilter;
  setStageFilter: (f: StageFilter) => void;
  sort: SortKey;
  setSort: (s: SortKey) => void;
  /** Non-archived applications matching the search, in the chosen sort order. */
  visibleApps: Application[];
  company: (app: Application) => Company;
  toast: string | null;
  showToast: (msg: string) => void;
  addJob: { open: boolean; stage: StageKey };
  openAddJob: (stage?: StageKey) => void;
  closeAddJob: () => void;
  /** Email shown in the preview panel. */
  previewEmailId: string | null;
  openEmailPreview: (id: string) => void;
  closeEmailPreview: () => void;
}

const Ctx = createContext<JobsUI | null>(null);

interface ProviderProps {
  children: ReactNode;
  initialView?: JobsView;
  initialSelected?: string | null;
  initialFilter?: StageFilter;
}

/** UI state for the Jobs page. Data itself lives in the shared, persisted store. */
export function JobsProvider({ children, initialView = 'board', initialSelected = null, initialFilter = 'all' }: ProviderProps) {
  const data = useJobsData();
  const [view, setView] = useState<JobsView>(initialView);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelected);
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>(initialFilter);
  const [sort, setSort] = useState<SortKey>('activity');
  const [toast, setToast] = useState<string | null>(null);
  const [addJob, setAddJob] = useState<{ open: boolean; stage: StageKey }>({ open: false, stage: 'applied' });
  const [previewEmailId, setPreviewEmailId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200);
  }, []);

  const value = useMemo<JobsUI | null>(() => {
    if (!data) return null;
    const q = query.trim().toLowerCase();
    const lastDate = (a: Application) => emailsOf(data, a.id)[0]?.date ?? a.updatedAt;
    const visibleApps = activeApps(data)
      .filter((a) => {
        if (!q) return true;
        const c = companyOf(data, a);
        return [c.name, c.domain, a.role, a.location, a.contact?.name ?? ''].some((s) => s.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sort === 'company') return companyOf(data, a).name.localeCompare(companyOf(data, b).name);
        if (sort === 'progress') return PROGRESS[b.stage] - PROGRESS[a.stage];
        // activity: starred & needs-action first, then most recent
        const pri = (x: Application) => (x.starred ? 2 : 0) + (needsAction(data, x) ? 1 : 0);
        return pri(b) - pri(a) || lastDate(b).localeCompare(lastDate(a));
      });
    return {
      data,
      view,
      setView,
      selectedId,
      openApplication: setSelectedId,
      closeApplication: () => setSelectedId(null),
      query,
      setQuery,
      stageFilter,
      setStageFilter,
      sort,
      setSort,
      visibleApps,
      company: (app) => companyOf(data, app),
      toast,
      showToast,
      addJob,
      openAddJob: (stage = 'applied') => setAddJob({ open: true, stage }),
      closeAddJob: () => setAddJob((s) => ({ ...s, open: false })),
      previewEmailId,
      openEmailPreview: setPreviewEmailId,
      closeEmailPreview: () => setPreviewEmailId(null),
    };
  }, [data, view, selectedId, query, stageFilter, sort, toast, showToast, addJob, previewEmailId]);

  if (!value) return <div className="h-full w-full rounded-[20px] bg-surface" />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useJobs() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useJobs must be used inside <JobsProvider>');
  return ctx;
}
