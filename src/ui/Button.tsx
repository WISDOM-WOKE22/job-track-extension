import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { Icon, type IconSvg } from './Icon';

type Variant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'dark';
type Size = 'm' | 'l';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: IconSvg;
  full?: boolean;
  children: ReactNode;
}

const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand text-white shadow-brand hover:bg-brand-ink',
  secondary: 'border border-line-strong bg-surface text-ink shadow-sm hover:bg-hover',
  soft: 'bg-brand-soft text-brand-ink hover:bg-brand-soft/70',
  ghost: 'text-brand hover:bg-brand-softer',
  dark: 'bg-inverse text-on-inverse hover:opacity-90',
};

const SIZE: Record<Size, string> = {
  m: 'h-10 gap-2 px-4 text-small font-medium',
  l: 'h-12 gap-2 px-[22px] text-body font-medium',
};

/** Pill button. Hover darkens, press scales to 98%, focus shows a 3px brand-soft ring. */
export function Button({ variant = 'primary', size = 'm', icon, full, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full whitespace-nowrap transition duration-150 ease-out',
        'active:scale-[0.98] focus-visible:ring-[3px] focus-visible:ring-brand-soft focus-visible:outline-none',
        'disabled:pointer-events-none disabled:opacity-40',
        VARIANT[variant],
        SIZE[size],
        full && 'w-full',
        className,
      )}
      {...rest}
    >
      {icon && <Icon icon={icon} size={size === 'l' ? 20 : 18} />}
      {children}
    </button>
  );
}

/** Round icon-only button (toolbar actions). Always pass a label for screen readers. */
export function IconButton({
  icon,
  label,
  className,
  size = 36,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { icon: IconSvg; label: string; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-2 transition hover:bg-hover focus-visible:ring-[3px] focus-visible:ring-brand-soft focus-visible:outline-none',
        className,
      )}
      {...rest}
    >
      <Icon icon={icon} size={Math.round(size / 2)} />
    </button>
  );
}
