import { ChevronRight, TriangleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, StatusChip, Text } from '@/components';
import type { Language } from '@/i18n';
import { formatDuration } from '@/i18n/format';
import { useTheme } from '@/theme';

import { reportChip, reportDateText } from '../presentation';
import type { SiteReportSummaryResponse } from '../types';

export interface SiteReportRowProps {
  report: SiteReportSummaryResponse;
  today: string;
  language?: Language;
  onPress: () => void;
}

/** A report in the list: job site, day, status, and the crew, hours and photos in tabular numerals. */
export function SiteReportRow({ report, today, language, onPress }: SiteReportRowProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const chip = reportChip(report.status, language);
  const date = reportDateText(report.date, today, language);
  const facts = [
    t('list.crew', { count: report.crewCount }),
    t('crew.hours', { duration: formatDuration(report.crewWorkedMinutes) }),
    ...(report.photoCount > 0 ? [t('list.photos', { count: report.photoCount })] : []),
  ].join(' · ');
  const flagged = report.hasIncidents || report.hasObstructions;
  const flags = [
    ...(report.hasIncidents ? [t('incidents.title')] : []),
    ...(report.hasObstructions ? [t('obstructions.title')] : []),
  ].join(' · ');
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={[report.jobSite.name, date, chip.label, facts, flags].filter(Boolean).join(', ')}
      testID={`site-report-row-${report.id}`}
      style={({ pressed }) => ({
        marginHorizontal: -theme.space[16],
        paddingHorizontal: theme.space[16],
        backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
      })}
    >
      <View
        style={[
          styles.row,
          { gap: theme.space[12], paddingVertical: theme.space[12], minHeight: theme.size.listRow },
        ]}
      >
        <View style={[styles.texts, { gap: theme.space[6] }]}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {report.jobSite.name}
          </Text>
          <View style={[styles.wrap, { gap: theme.space[8] }]}>
            <StatusChip label={chip.label} tone={chip.tone} icon={chip.icon} />
            <Text variant="labelCaption" color="textSecondary">
              {date}
            </Text>
          </View>
          <Text variant="labelCaption" color="textSecondary" tabular>
            {facts}
          </Text>
          {flagged ? (
            <View style={[styles.wrap, { gap: theme.space[6] }]}>
              <Icon icon={TriangleAlert} size={theme.size.iconSm} color={theme.colors.statusWarningText} />
              <Text variant="labelCaption" color="statusWarningText">
                {flags}
              </Text>
            </View>
          ) : null}
        </View>
        <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
