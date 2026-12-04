import { View } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Icon, type LucideIcon } from './icons';

export interface IconTileProps {
  icon: LucideIcon;
  /**
   * Kept for compatibility: icons no longer sit on tinted squares or circles. A solid status fill (e.g.
   * Status/Success behind an on-colour check) becomes the icon's colour so the meaning stays.
   */
  background?: ColorName;
  /** Icon colour. Default Text/Secondary. */
  color?: ColorName;
  /** Space the caller used to reserve: under 48 the icon is drawn at 20, from 48 up at 24. */
  size?: number;
  /** Kept for compatibility; the icon follows `size` and never exceeds the 24 px text-size icon. */
  iconSize?: number;
  /** Kept for compatibility. */
  round?: boolean;
}

/** Solid fills whose icon used the matching on-colour; without the fill the icon takes the fill's colour. */
const SOLID_FILLS: ReadonlySet<ColorName> = new Set<ColorName>([
  'statusSuccess',
  'statusWarning',
  'statusDanger',
  'actionPrimary',
  'accentDefault',
  'surfaceBrand',
]);

const LARGE_FROM = 48;

/**
 * A recognition icon at text size (Visual direction: no tinted circles or squares). Rows get the 20 px icon,
 * dialogs, sheets and states the 24 px icon.
 */
export function IconTile({ icon, background, color = 'textSecondary', size = 40, iconSize }: IconTileProps) {
  const theme = useTheme();
  const glyph = size >= LARGE_FROM ? theme.size.icon : theme.size.iconMd;
  const resolved = Math.min(iconSize ?? glyph, glyph);
  const tone: ColorName =
    background && SOLID_FILLS.has(background)
      ? background === 'surfaceBrand'
        ? 'textPrimary'
        : background
      : color;
  return (
    <View style={{ width: resolved, height: resolved }}>
      <Icon icon={icon} size={resolved} color={theme.colors[tone]} />
    </View>
  );
}
