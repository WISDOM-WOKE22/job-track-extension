import { useState } from 'react';
import { ArrowDown01Icon, Sorting01Icon, PlusSignIcon } from '@hugeicons/core-free-icons';
import { PIPELINE, STAGES } from '@/shared/stages';
import { actions, emailsOf, lastActivity, nextStepOf } from '@/shared/store';
import type { StageKey } from '@/shared/types';
import { CountPill, Icon, IconButton, Menu, StageTile, cn } from '@/ui';
import { useJobs, type SortKey } from '../store';
import { KanbanCard } from './KanbanCard';

const SORT_LABEL: Record<SortKey, string> = { activity: 'Recent activity', company: 'Company A–Z', progress: 'Furthest along' };

/** Sort dropdown shared by Board and List. */
export function SortMenu() {
  const { sort, setSort } = useJobs();
  return (
    <Menu
      width={200}
      trigger={({ toggle }) => (
        <button type="button" onClick={toggle} className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-line px-2.5 py-1.5 text-small font-medium whitespace-nowrap text-ink-2 hover:bg-hover">
          <Icon icon={Sorting01Icon} size={14} className="text-ink-3" />
          {SORT_LABEL[sort]}
          <Icon icon={ArrowDown01Icon} size={14} className="text-ink-3" />
        </button>
      )}
      sections={[{ title: 'Sort by', items: (Object.keys(SORT_LABEL) as SortKey[]).map((k) => ({ label: SORT_LABEL[k], checked: sort === k, onSelect: () => setSort(k) })) }]}
    />
  );
}

export function BoardView() {
  const { data, visibleApps, company, openApplication, selectedId, showToast, openAddJob, query } = useJobs();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<StageKey | null>(null);
  const dragApp = visibleApps.find((a) => a.id === dragId);

  const move = (id: string, stage: StageKey) => {
    const app = visibleApps.find((a) => a.id === id);
    if (!app || app.stage === stage) return;
    actions.moveApplication(id, stage);
    showToast(`${company(app).name} moved to ${STAGES[stage].label}`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="flex items-center gap-2 pr-7">
        <h2 className="text-h2">Pipeline</h2>
        <CountPill>
          {visibleApps.length} applications · {new Set(visibleApps.map((a) => a.companyId)).size} companies
        </CountPill>
        {query && <span className="text-caption text-ink-3">matching “{query}”</span>}
        <span className="flex-1" />
        <SortMenu />
      </div>

      <div className="flex min-h-0 flex-1 gap-3.5 overflow-x-auto pr-7 pb-1">
        {PIPELINE.map((stage) => {
          const items = visibleApps.filter((a) => a.stage === stage);
          const isTarget = dragApp && overStage === stage && dragApp.stage !== stage;
          return (
            <section key={stage} aria-label={STAGES[stage].label} className="flex w-[264px] shrink-0 flex-col gap-2.5">
              <header className="flex items-center gap-2.5 pb-1">
                <StageTile stage={stage} size="s" />
                <h3 className="text-h3">{STAGES[stage].label}</h3>
                <CountPill>{items.length}</CountPill>
                <span className="flex-1" />
                <IconButton icon={PlusSignIcon} label={`Add a job to ${STAGES[stage].label}`} size={28} onClick={() => openAddJob(stage)} />
              </header>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverStage(stage);
                }}
                onDragLeave={() => setOverStage((s) => (s === stage ? null : s))}
                onDrop={() => {
                  if (dragId) move(dragId, stage);
                  setDragId(null);
                  setOverStage(null);
                }}
                className={cn('flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto rounded-[20px] bg-canvas p-1 transition', isTarget && 'ring-[1.5px] ring-brand ring-inset')}
              >
                {items.map((app) => (
                  <KanbanCard
                    key={app.id}
                    app={app}
                    company={company(app)}
                    nextStep={nextStepOf(data, app)}
                    emailCount={emailsOf(data, app.id).length}
                    lastActivity={lastActivity(data, app)}
                    selected={selectedId === app.id}
                    dragging={dragId === app.id}
                    onOpen={() => openApplication(app.id)}
                    onMove={(s) => move(app.id, s)}
                    onToggleStar={() => actions.toggleStar(app.id)}
                    onArchive={() => {
                      actions.archiveApplication(app.id);
                      showToast(`${company(app).name} archived`);
                    }}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDragId(app.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverStage(null);
                    }}
                  />
                ))}
                {isTarget && (
                  <div className={cn('flex flex-col items-center gap-2 rounded-[18px] border-[1.5px] border-dashed bg-stage-soft py-5 text-center', STAGES[stage].border)}>
                    <StageTile stage={stage} size="m" />
                    <p className="text-small font-medium text-stage-ink">Drop to mark as {STAGES[stage].label}</p>
                  </div>
                )}
                {items.length === 0 && !isTarget && (
                  <button type="button" onClick={() => openAddJob(stage)} className="cursor-pointer rounded-[18px] border border-dashed border-line-strong py-6 text-center text-small text-ink-3 hover:bg-surface">
                    {query ? 'No matches' : '+ Add a job'}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
