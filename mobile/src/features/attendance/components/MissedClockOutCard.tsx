import { TriangleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton, Icon, Text } from '@/components';
import { useTheme } from '@/theme';

export interface MissedClockOutCardProps {
  /** "Thursday, 26 Nov" */
  date: string;
  /** "07:05" */
  startTime: string;
  onRequestCorrection: () => void;
  onLater: () => void;
}

/** "You forgot to stop work" on Home the morning after (design/screens/home/forgotten-clock-out). */
export function MissedClockOutCard({
  date,
  startTime,
  onRequestCorrection,
  onLater,
}: MissedClockOutCardProps) {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  return (
    <View
      testID="missed-clock-out"
      accessibilityRole="alert"
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.statusDangerSubtle,
          borderColor: theme.colors.statusDanger,
          borderRadius: theme.radius.card,
          padding: theme.space[16],
          gap: theme.space[12],
        },
      ]}
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <Icon icon={TriangleAlert} size={theme.size.icon} color={theme.colors.statusDangerText} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{t('missed.title')}</Text>
          <Text variant="bodySmall" color="textSecondary">
            {t('missed.body', { date, time: startTime })}
          </Text>
        </View>
      </View>
      <View style={[styles.actions, { gap: theme.space[8] }]}>
        <View style={styles.flex}>
          <AppButton label={t('missed.action')} size="compact" onPress={onRequestCorrection} />
        </View>
        <Pressable
          onPress={onLater}
          accessibilityRole="button"
          testID="missed-later"
          style={({ pressed }) => [
            styles.later,
            {
              minHeight: theme.size.touchMinimum,
              paddingHorizontal: theme.space[16],
              borderRadius: theme.radius.control,
            },
            pressed ? { backgroundColor: theme.colors.statusDangerSubtlePressed } : null,
          ]}
        >
          <Text variant="labelButtonCompact">{t('missed.later')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth * 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  actions: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  later: { alignItems: 'center', justifyContent: 'center' },
});
