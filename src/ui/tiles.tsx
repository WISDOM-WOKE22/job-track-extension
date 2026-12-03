import { STAGES } from '@/shared/stages';
import type { StageKey } from '@/shared/types';
import { cn } from './cn';
import { Icon, type IconSvg } from './Icon';

export type TileSize = 'xs' | 's' | 'm' | 'l' | 'xl';

// Box size, icon size, radius, stroke — matches the Figma "Stage Tile" / "Icon Tile" sets.
const SIZE: Record<TileSize, { box: string; icon: number; stroke: number }> = {
  xs: { box: 'size-6 rounded-lg', icon: 14, stroke: 1.6 },
  s: { box: 'size-8 rounded-[10px]', icon: 18, stroke: 1.6 },
  m: { box: 'size-11 rounded-[14px]', icon: 22, stroke: 1.8 },
  l: { box: 'size-14 rounded-[18px]', icon: 28, stroke: 2 },
  xl: { box: 'size-[72px] rounded-[22px]', icon: 36, stroke: 2.2 },
};

interface StageTileProps {
  stage: StageKey;
  size?: TileSize;
  /** "soft" = neutral tile + colored icon (default). "brand" / "muted" for journey states. */
  tone?: 'soft' | 'brand' | 'muted' | 'inverse';
  icon?: IconSvg;
  className?: string;
}

/** Big, friendly stage icon in a neutral tile. Color lives only on the icon. */
export function StageTile({ stage, size = 'm', tone = 'soft', icon, className }: StageTileProps) {
  const s = SIZE[size];
  const cfg = STAGES[stage];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        s.box,
        tone === 'soft' && ['bg-stage-soft', cfg.text],
        tone === 'brand' && 'bg-brand-soft text-brand',
        tone === 'muted' && 'bg-sunken text-ink-3',
        tone === 'inverse' && 'bg-surface',
        tone === 'inverse' && cfg.text,
        className,
      )}
    >
      <Icon icon={icon ?? cfg.icon} size={s.icon} strokeWidth={s.stroke} />
    </span>
  );
}

interface IconTileProps {
  icon: IconSvg;
  size?: TileSize;
  tone?: 'brand' | 'neutral' | 'solid' | 'plain';
  className?: string;
}

/** Generic action/feature tile (instance-swap icon in Figma). */
export function IconTile({ icon, size = 'm', tone = 'brand', className }: IconTileProps) {
  const s = SIZE[size];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        s.box,
        tone === 'brand' && 'bg-brand-soft text-brand',
        tone === 'neutral' && 'bg-sunken text-ink-2',
        tone === 'solid' && 'bg-brand text-white',
        tone === 'plain' && 'border border-line bg-surface text-ink-2',
        className,
      )}
    >
      <Icon icon={icon} size={s.icon} strokeWidth={s.stroke} />
    </span>
  );
}
