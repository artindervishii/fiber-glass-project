import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, StatusChip, Text } from '@/components';
import { isLanguage } from '@/i18n';
import { formatShortDate, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import type { LeavePreview } from '../types';

/** "25 Dec (1. Weihnachtstag), 26 Dec" for the holidays the preview left out. */
export function excludedHolidaysText(preview: LeavePreview, language?: 'en' | 'de' | 'sq'): string | null {
  const holidays = preview.excludedDates.filter((d) => d.reason === 'HOLIDAY');
  if (holidays.length === 0) return null;
  return holidays
    .map(
      (d) =>
        `${formatShortDate(parseLocalDate(d.date), language)}${d.holidayName ? ` (${d.holidayName})` : ''}`,
    )
    .join(', ');
}

/** "5 working days" card under the dates (leave/new-request). */
export function WorkingDaysCard({ preview }: { preview: LeavePreview }) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('leave');
  const holidays = excludedHolidaysText(preview, isLanguage(i18n.language) ? i18n.language : undefined);
  return (
    <View
      testID="leave-working-days"
      accessible
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: theme.colors.surfaceSunken,
        borderRadius: theme.radius.card,
        padding: theme.space[16],
        gap: theme.space[4],
      }}
    >
      <View style={[styles.row, { gap: theme.space[8] }]}>
        <Text variant="displayNumeral">{preview.workingDays}</Text>
        <Text variant="labelButton" style={{ paddingBottom: theme.space[4] }}>
          {t('form.workingDaysUnit', { count: preview.workingDays })}
        </Text>
      </View>
      <Text variant="labelCaption" color="textSecondary">
        {t('form.workingDaysCaption')}
      </Text>
      {holidays ? (
        <Text variant="labelCaption" color="textSecondary">
          {t('form.holidaysLeftOut', { list: holidays })}
        </Text>
      ) : null}
    </View>
  );
}

/** Small "3 working days" chip (sick leave). */
export function WorkingDaysChip({ days }: { days: number }) {
  const { t } = useTranslation('common');
  return (
    <StatusChip
      tone="neutral"
      icon={Check}
      label={t('dateRange.workingDays', { count: days })}
      testID="leave-working-days"
    />
  );
}

/** "Annual leave balance · 6 days now · 1 day after this request". */
export function BalanceCard({ before, after }: { before: number; after: number | null }) {
  const theme = useTheme();
  const { t } = useTranslation('leave');
  return (
    <Card testID="leave-balance-line">
      <View style={{ gap: theme.space[2] }}>
        <Text variant="labelCaption" color="textTertiary">
          {t('form.balanceTitle')}
        </Text>
        <Text variant="bodyStrong">
          {after === null
            ? t('form.balanceAvailable', { count: before })
            : `${t('form.balanceNow', { count: before })} · ${t('form.balanceAfter', { count: after })}`}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
});
