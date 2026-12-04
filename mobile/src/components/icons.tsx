import type { LucideIcon } from 'lucide-react-native';

export type { LucideIcon };

/**
 * Icon rules: lucide outlines with the same 1.75 px stroke at every size (absolute, so a 16 px chip icon and a
 * 24 px tab icon look alike); only play, stop and status dots are filled. Sizes come from `theme.size`:
 * `iconSm` 16 in chips and captions, `iconMd` 20 next to body text and in rows, `icon` 24 standalone.
 */
export const ICON_STROKE = 1.75;

export interface IconSpec {
  icon: LucideIcon;
  /** Filled glyph (play, stop, live dot). */
  filled?: boolean;
}

interface IconProps extends IconSpec {
  size: number;
  color: string;
}

export function Icon({ icon: Glyph, filled, size, color }: IconProps) {
  return (
    <Glyph
      size={size}
      color={color}
      strokeWidth={ICON_STROKE}
      absoluteStrokeWidth
      fill={filled ? color : 'none'}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
