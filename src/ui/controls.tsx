import { STAGES } from '@/shared/stages';
import type { StageKey } from '@/shared/types';
import { cn } from './cn';
import { Icon, type IconSvg } from './Icon';

/** 5-segment pipeline progress, filled with the stage color. */
export function ProgressSegments({ stage, value, total = 5, className }: { stage: StageKey; value: number; total?: number; className?: string }) {
  return (
    <div className={cn('flex gap-1', className)} role="meter" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label="Pipeline progress">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn('h-1 flex-1 rounded-full', i < value ? STAGES[stage].bg : 'bg-sunken')} />
      ))}
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IconSvg;
}

/** Board / List / Calendar switch and Week / Month switch. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'm',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: 's' | 'm';
}) {
  return (
    <div role="tablist" className={cn('inline-flex rounded-[14px] bg-sunken', size === 'm' ? 'gap-0.5 p-1' : 'gap-0.5 p-[3px]')}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] transition',
              size === 'm' ? 'py-[7px] pr-3.5 pl-3 text-small font-medium' : 'px-2.5 py-[5px] text-caption',
              active ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {o.icon && <Icon icon={o.icon} size={16} className={active ? 'text-brand' : 'text-ink-3'} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition', checked ? 'bg-brand' : 'bg-line-strong')}
    >
      <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

/** Circular progress (sync ring). Solid stroke, no gradients. */
export function ProgressRing({ value, size = 72, stroke = 6, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-sunken" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value)}
          className="stroke-brand transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Small spinner used on the "doing" checklist row. */
export function Spinner({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin">
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3" className="stroke-sunken" />
      <path d="M12 3a9 9 0 0 1 9 9" fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-brand" />
    </svg>
  );
}
