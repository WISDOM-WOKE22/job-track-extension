import { HugeiconsIcon } from '@hugeicons/react';
import type { ComponentProps } from 'react';

export type IconSvg = ComponentProps<typeof HugeiconsIcon>['icon'];

interface IconProps {
  icon: IconSvg;
  size?: number;
  strokeWidth?: number;
  className?: string;
  label?: string;
}

/** Hugeicons Stroke Rounded. Color comes from `currentColor`, so set it with a text-* class. */
export function Icon({ icon, size = 20, strokeWidth, className, label }: IconProps) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    />
  );
}
