import { StyleSheet, View } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Icon, type LucideIcon } from './icons';

export interface IconTileProps {
  icon: LucideIcon;
  /** Tile fill. Default Surface/Sunken. */
  background?: ColorName;
  /** Icon colour. Default Text/Secondary. */
  color?: ColorName;
  /** Tile size (40 in rows, 48 in dialogs, 56/64/96 in empty and error states). */
  size?: number;
  iconSize?: number;
  /** Circle instead of a rounded square. */
  round?: boolean;
}

const TILE_RADIUS_RATIO = 0.25;

/** Icon in a tinted square or circle, used by rows, dialogs and empty states. */
export function IconTile({
  icon,
  background = 'surfaceSunken',
  color = 'textSecondary',
  size = 40,
  iconSize = 24,
  round = false,
}: IconTileProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: round ? size / 2 : Math.round(size * TILE_RADIUS_RATIO),
          backgroundColor: theme.colors[background],
        },
      ]}
    >
      <Icon icon={icon} size={iconSize} color={theme.colors[color]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
