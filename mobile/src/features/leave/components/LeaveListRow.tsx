import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, StatusChip, Text } from '@/components';
import { requestStatusChip } from '@/features/hours/presentation';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { leaveRowCaption } from '../presentation';
import type { LeaveRequest } from '../types';

const ROW = 52;

/** A leave request inside the grouped Upcoming / History cards (leave/overview). */
export function LeaveListRow({ request, onPress }: { request: LeaveRequest; onPress: (id: string) => void }) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('leave');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const chip = requestStatusChip(request.status);
  const title = t(`type.${request.type}`);
  const caption = leaveRowCaption(request, language);
  return (
    <Pressable
      testID={`leave-row-${request.id}`}
      onPress={() => {
        haptics.light();
        onPress(request.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${caption}, ${chip.label}`}
      style={({ pressed }) => ({
        marginHorizontal: -theme.space[16],
        paddingHorizontal: theme.space[16],
        backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
      })}
    >
      <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[6], minHeight: ROW }]}>
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="labelCaption" color="textTertiary">
            {caption}
          </Text>
        </View>
        <StatusChip {...chip} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
