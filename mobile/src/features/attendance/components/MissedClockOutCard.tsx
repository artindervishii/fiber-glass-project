import { TriangleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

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
      style={{
        backgroundColor: theme.colors.statusDangerSubtle,
        borderRadius: theme.radius.card,
        padding: theme.space[16],
        gap: theme.space[12],
      }}
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <Icon icon={TriangleAlert} size={theme.size.iconMd} color={theme.colors.statusDangerText} />
        <View style={styles.flex}>
          <Text variant="titleRow">{t('missed.title')}</Text>
          <Text variant="bodySmall" color="textSecondary" tabular>
            {t('missed.body', { date, time: startTime })}
          </Text>
        </View>
      </View>
      {/* Start Work stays the screen's one primary action; fixing yesterday is the outlined one here. */}
      <View style={[styles.actions, { gap: theme.space[8] }]}>
        <AppButton
          label={t('missed.action')}
          variant="outline"
          size="compact"
          fullWidth={false}
          onPress={onRequestCorrection}
          testID="missed-correct"
        />
        <AppButton
          label={t('missed.later')}
          variant="ghost"
          size="compact"
          fullWidth={false}
          onPress={onLater}
          testID="missed-later"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  flex: { flex: 1 },
});
