import type { ReactNode } from 'react';
import { STAGES } from '@/shared/stages';
import type { StageKey } from '@/shared/types';
import { cn } from './cn';
import { Icon, type IconSvg } from './Icon';

/** Stage icon + label. Neutral surface, color only on the icon. */
export function StagePill({ stage, className }: { stage: StageKey; className?: string }) {
  const cfg = STAGES[stage];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-stage-soft py-1 pr-2.5 pl-2 text-caption font-medium text-stage-ink',
        className,
      )}
    >
      <Icon icon={cfg.icon} size={14} className={cfg.text} />
      {cfg.label}
    </span>
  );
}

/** AI-detected email subtype ("Next round", "Offer letter") marked with the stage dot. */
export function CategoryChip({ stage, label }: { stage: StageKey; label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-stage-soft py-[3px] pr-2.5 pl-2 text-caption text-stage-ink">
      <span className={cn('size-1.5 rounded-full', STAGES[stage].bg)} />
      {label}
    </span>
  );
}

/** Small neutral count bubble ("3", "24 applications"). */
export function CountPill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'inverse' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-caption',
        tone === 'neutral' && 'bg-sunken text-ink-2',
        tone === 'brand' && 'bg-brand text-white',
        tone === 'inverse' && 'bg-on-inverse/15 text-on-inverse',
      )}
    >
      {children}
    </span>
  );
}

/** "Thu, 2:00 PM" style next-step chip. Brand for the most urgent, neutral otherwise. */
export function NextStepChip({ icon, children, tone = 'neutral' }: { icon: IconSvg; children: ReactNode; tone?: 'brand' | 'neutral' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-lg py-1 pr-2.5 pl-2 text-caption',
        tone === 'brand' ? 'bg-brand-soft text-brand-ink' : 'bg-stage-soft text-stage-ink',
      )}
    >
      <Icon icon={icon} size={14} className={tone === 'brand' ? 'text-brand' : 'text-ink-3'} />
      {children}
    </span>
  );
}

/** Live/listening indicator with a soft pulse. */
export function LiveDot({ className }: { className?: string }) {
  return <span className={cn('inline-block size-2 rounded-full bg-stage-offer animate-pulse-dot', className)} />;
}
