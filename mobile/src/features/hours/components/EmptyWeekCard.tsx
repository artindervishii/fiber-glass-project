import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, Card, Text } from '@/components';
import { isLanguage } from '@/i18n';
import { formatWeekdayShort, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import type { TimesheetDaySummary } from '../types';

const MARKER = 14;
const LINE = 2;

/** Current week with nothing recorded yet (hours/empty-timesheet): an unlit strand and a way to Home. */
export function EmptyWeekCard({
  days,
  onGoHome,
}: {
  days: readonly TimesheetDaySummary[];
  onGoHome: () => void;
}) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('hours');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  return (
    <Card padding={theme.space[16]} testID="hours-empty-week">
      <View style={{ gap: theme.space[20] }}>
        <View style={[styles.strand, { marginTop: theme.space[4] }]}>
          <View
            style={[styles.line, { backgroundColor: theme.colors.borderDefault, top: MARKER / 2 - LINE / 2 }]}
          />
          {days.map((day) => {
            const offDay = day.dayType !== 'WORKDAY';
            return (
              <View key={day.date} style={[styles.day, { gap: theme.space[4] }]}>
                <View
                  style={[
                    styles.marker,
                    offDay
                      ? {
                          backgroundColor: theme.colors.borderStrong,
                          borderColor: theme.colors.surfaceDefault,
                        }
                      : {
                          backgroundColor: theme.colors.surfaceDefault,
                          borderColor: theme.colors.borderStrong,
                        },
                  ]}
                />
                <Text variant="labelStrandDay" color="textTertiary" align="center">
                  {formatWeekdayShort(parseLocalDate(day.date), language)}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={{ gap: theme.space[8] }}>
          <Text variant="headingTitle" align="center" accessibilityRole="header">
            {t('empty.title')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary" align="center">
            {t('empty.body')}
          </Text>
        </View>
        <AppButton label={t('empty.action')} variant="secondary" onPress={onGoHome} testID="hours-go-home" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  strand: { flexDirection: 'row' },
  line: { position: 'absolute', left: '7%', right: '7%', height: LINE },
  day: { flex: 1, alignItems: 'center' },
  marker: { width: MARKER, height: MARKER, borderRadius: MARKER / 2, borderWidth: LINE },
});
