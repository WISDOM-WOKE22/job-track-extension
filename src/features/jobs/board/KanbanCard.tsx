import type { DragEvent } from 'react';
import {
  AiMagicIcon,
  Archive02Icon,
  Calendar03Icon,
  DragDropVerticalIcon,
  HourglassIcon,
  Mail01Icon,
  Message01Icon,
  MoreHorizontalIcon,
  StarIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { PIPELINE, STAGES } from '@/shared/stages';
import { PROGRESS, type NextStep } from '@/shared/store';
import type { Application, Company, StageKey } from '@/shared/types';
import { CompanyLogo, Icon, Menu, NextStepChip, ProgressSegments, StageTile, cn } from '@/ui';

interface KanbanCardProps {
  app: Application;
  company: Company;
  nextStep?: NextStep;
  emailCount: number;
  lastActivity: string;
  selected?: boolean;
  dragging?: boolean;
  onOpen?: () => void;
  onMove?: (stage: StageKey) => void;
  onToggleStar?: () => void;
  onArchive?: () => void;
  onDragStart?: (e: DragEvent) => void;
  onDragEnd?: () => void;
}

const NEXT_ICON: Record<NextStep['kind'], typeof Calendar03Icon> = {
  pick: Calendar03Icon,
  event: Calendar03Icon,
  deadline: HourglassIcon,
  reply: Message01Icon,
};

/** One application on the board. Hover lifts + shows the drag handle; dragging fades it in place. */
export function KanbanCard({ app, company, nextStep, emailCount, lastActivity, selected, dragging, onOpen, onMove, onToggleStar, onArchive, onDragStart, onDragEnd }: KanbanCardProps) {
  const moveTargets: StageKey[] = [...PIPELINE, 'outreach'];
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && onOpen?.()}
      tabIndex={0}
      aria-label={`${company.name}, ${app.role}`}
      className={cn(
        'group relative flex cursor-pointer flex-col gap-3 rounded-[18px] border bg-surface p-3.5 pb-3 shadow-sm transition duration-150 ease-out',
        'hover:border-line-strong hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-soft focus-visible:outline-none',
        selected ? 'border-2 border-brand bg-brand-softer' : 'border-line',
        dragging && 'opacity-40',
      )}
    >
      <span className="absolute top-4 -left-5 text-ink-3 opacity-0 transition group-hover:opacity-100">
        <Icon icon={DragDropVerticalIcon} size={18} />
      </span>
      <div className="flex items-center gap-2.5">
        <CompanyLogo name={company.name} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 truncate text-body font-medium">
            {company.name}
            {app.starred && <Icon icon={StarIcon} size={14} className="shrink-0 text-stage-assessment" />}
          </p>
          <p className="truncate text-caption text-ink-3">{app.role}</p>
        </div>
        <Menu
          width={210}
          trigger={({ toggle, open }) => (
            <button
              type="button"
              aria-label="Card actions"
              onClick={toggle}
              className={cn('inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 hover:bg-hover hover:text-ink', open && 'bg-hover text-ink')}
            >
              <Icon icon={MoreHorizontalIcon} size={18} />
            </button>
          )}
          sections={[
            {
              items: [
                { label: 'Open', icon: ViewIcon, onSelect: () => onOpen?.() },
                { label: app.starred ? 'Unstar' : 'Star', icon: StarIcon, onSelect: () => onToggleStar?.() },
              ],
            },
            {
              title: 'Move to',
              items: moveTargets
                .filter((s) => s !== app.stage)
                .map((s) => ({ label: STAGES[s].label, lead: <StageTile stage={s} size="xs" />, onSelect: () => onMove?.(s) })),
            },
            { items: [{ label: 'Archive', icon: Archive02Icon, danger: true, onSelect: () => onArchive?.() }] },
          ]}
        />
      </div>
      {app.summary && (
        <p className="flex gap-2 rounded-xl bg-canvas px-2.5 py-2 text-small text-ink-2">
          <Icon icon={AiMagicIcon} size={14} className="mt-0.5 shrink-0 text-brand" />
          <span className="line-clamp-2">{app.summary}</span>
        </p>
      )}
      <ProgressSegments stage={app.stage} value={PROGRESS[app.stage]} />
      <div className="flex items-center gap-1.5 text-caption text-ink-3">
        {nextStep && (
          <NextStepChip icon={NEXT_ICON[nextStep.kind]} tone={nextStep.urgent ? 'brand' : 'neutral'}>
            {nextStep.label}
          </NextStepChip>
        )}
        <span className="flex-1" />
        <Icon icon={Mail01Icon} size={14} />
        {emailCount}
        <span>·</span>
        {lastActivity}
      </div>
    </article>
  );
}
