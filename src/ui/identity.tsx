import { cn } from './cn';

/** Neutral monogram until we fetch a real favicon: white tile, hairline border, dark initial. */
export function CompanyLogo({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), fontSize: Math.max(10, Math.round(size * 0.4)) }}
      className={cn('inline-flex shrink-0 items-center justify-center border border-line-strong bg-surface font-medium text-ink', className)}
    >
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}

export function Avatar({ initials, size = 36, className }: { initials: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.34)) }}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-sunken font-medium text-ink-2', className)}
    >
      {initials}
    </span>
  );
}
