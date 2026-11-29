import type { LucideIcon } from 'lucide-react-native';

export type { LucideIcon };

/** Icon rules (handoff 3): 2 px stroke at every size; only play and stop are filled. */
export const ICON_STROKE = 2;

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
      fill={filled ? color : 'none'}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
