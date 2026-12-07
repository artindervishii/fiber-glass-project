import { StyleSheet, View } from 'react-native';

import { Icon, SkeletonText, Text, type LucideIcon } from '@/components';
import { useTheme, type ColorName } from '@/theme';

interface InfoRowProps {
  icon: LucideIcon;
  /** Small label on top ("Team"); optional for title + caption rows. */
  label?: string;
  /** Main value ("Crew 4 · Underground North"); a skeleton while undefined and `loading`. */
  value?: string;
  /** Second line under the value ("One position, with the time"). */
  caption?: string;
  iconColor?: ColorName;
  loading?: boolean;
}

/** Read-only row in a ListGroup: icon, small label and a strong value (company-managed data). */
export function InfoRow({
  icon,
  label,
  value,
  caption,
  iconColor = 'textSecondary',
  loading = false,
}: InfoRowProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.row,
        {
          gap: theme.space[12],
          paddingVertical: theme.space[6],
          minHeight: theme.size.touchMinimum + theme.space[4],
        },
      ]}
      accessible
      accessibilityLabel={[label, value, caption].filter(Boolean).join(', ')}
    >
      <Icon icon={icon} size={theme.size.icon} color={theme.colors[iconColor]} />
      <View style={styles.texts}>
        {label ? (
          <Text variant="labelCaption" color="textTertiary">
            {label}
          </Text>
        ) : null}
        {value !== undefined ? (
          <Text variant="bodyStrong">{value}</Text>
        ) : loading ? (
          <SkeletonText variant="bodyStrong" width="70%" testID="info-row-loading" />
        ) : null}
        {caption ? (
          <Text variant="labelCaption" color="textTertiary">
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1 },
});
