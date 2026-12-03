import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Cancel01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { cn } from './cn';
import { Icon, type IconSvg } from './Icon';
import { IconButton } from './Button';

/**
 * Close on outside click / Escape. Listens on the component's own root node: inside Gmail
 * we live in a shadow root, and events are stopped at its host, so `document` never sees them.
 */
function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const root = (ref.current?.getRootNode() ?? document) as Document | ShadowRoot;
    const onDown = (e: Event) => {
      if (ref.current && !e.composedPath().includes(ref.current)) onClose();
    };
    const onKey = (e: Event) => (e as KeyboardEvent).key === 'Escape' && onClose();
    root.addEventListener('mousedown', onDown);
    root.addEventListener('keydown', onKey);
    return () => {
      root.removeEventListener('mousedown', onDown);
      root.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return ref;
}

export interface MenuItem {
  label: string;
  icon?: IconSvg;
  onSelect: () => void;
  checked?: boolean;
  danger?: boolean;
  /** Small left-aligned node (e.g. a stage tile) instead of an icon. */
  lead?: ReactNode;
}

export interface MenuSection {
  title?: string;
  items: MenuItem[];
}

/** Dropdown menu anchored to its trigger. */
export function Menu({
  trigger,
  sections,
  align = 'end',
  width = 220,
  direction = 'down',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  sections: MenuSection[];
  align?: 'start' | 'end';
  width?: number;
  direction?: 'down' | 'up';
}) {
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const open = pos !== null;
  const close = () => setPos(null);
  const ref = useDismiss(open, close);

  // Fixed positioning from the trigger's rect: never clipped by scrolling columns/lists,
  // and flips upward when there isn't room below.
  const toggle = () => {
    if (open) return close();
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const up = direction === 'up' || (below < 320 && r.top > below);
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, align === 'end' ? r.right - width : r.left));
    setPos(up ? { left, bottom: window.innerHeight - r.top + 6, maxHeight: r.top - 16 } : { left, top: r.bottom + 6, maxHeight: below - 16 });
  };

  useEffect(() => {
    if (!open) return;
    const root = (ref.current?.getRootNode() ?? document) as Document | ShadowRoot;
    const onScroll = () => close();
    root.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      root.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={ref} className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      {trigger({ open, toggle })}
      {pos && (
        <div
          role="menu"
          style={{ width, position: 'fixed', left: pos.left, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
          className="z-[1000] overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 font-sans text-ink shadow-lg"
        >
          {sections.map((s, i) => (
            <div key={i} className={cn(i > 0 && 'mt-1 border-t border-line pt-1')}>
              {s.title && <p className="px-2.5 pt-1.5 pb-1 text-overline text-ink-3 uppercase">{s.title}</p>}
              {s.items.map((it) => (
                <button
                  key={it.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    it.onSelect();
                    close();
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-small transition hover:bg-hover',
                    it.danger ? 'text-stage-rejected' : 'text-ink',
                  )}
                >
                  {it.lead ?? (it.icon && <Icon icon={it.icon} size={16} className={it.danger ? 'text-stage-rejected' : 'text-ink-3'} />)}
                  <span className="flex-1">{it.label}</span>
                  {it.checked && <Icon icon={Tick02Icon} size={16} className="text-brand" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Centered modal dialog over the current surface. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  width = 480,
  fixed,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  /** Cover the viewport instead of the nearest positioned parent. */
  fixed?: boolean;
}) {
  const ref = useDismiss(open, onClose);
  if (!open) return null;
  return (
    <div className={cn(fixed ? 'fixed z-[1000]' : 'absolute z-50', 'inset-0 flex items-start justify-center bg-ink/30 p-6 pt-[10vh] font-sans text-ink')}>
      <div ref={ref} role="dialog" aria-label={title} style={{ width }} className="max-h-full overflow-y-auto rounded-3xl bg-surface shadow-lg">
        <div className="flex items-center gap-2 border-b border-line px-6 py-4">
          <h2 className="flex-1 text-h2">{title}</h2>
          <IconButton icon={Cancel01Icon} label="Close" onClick={onClose} size={32} />
        </div>
        <div className="flex flex-col gap-4 px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

const fieldClass =
  'h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-body text-ink outline-none transition placeholder:text-ink-3 focus:border-brand focus:ring-[3px] focus:ring-brand-soft';

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  autoFocus,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoFocus?: boolean;
  required?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption text-ink-2">
        {label}
        {required && <span className="text-stage-rejected"> *</span>}
      </span>
      <input type={type} value={value} autoFocus={autoFocus} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={fieldClass} />
    </label>
  );
}

export function TextArea({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption text-ink-2">{label}</span>
      <textarea value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} rows={3} className={cn(fieldClass, 'h-auto py-2')} />
    </label>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption text-ink-2">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className={cn(fieldClass, 'cursor-pointer')}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
