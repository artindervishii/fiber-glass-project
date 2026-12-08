import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, ClipboardList } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useErrorMessage } from '@/api';
import { Card, Icon, showToast, SkeletonChip, Spinner, StatusChip, Text } from '@/components';
import { useMyJobSites } from '@/features/attendance/api';
import { useCurrentUser } from '@/features/auth';
import { zonedIsoDate } from '@/features/hours/datetime';
import { isLanguage } from '@/i18n';
import { useOfflineStore } from '@/offline/store';
import { useTheme } from '@/theme';

import { useCanWriteSiteReports } from './access';
import { createSiteReport, siteReportKeys, useSiteReportForDay } from './api';
import { reportChip } from './presentation';

export interface SiteReportHomeCardProps {
  /** The open session's job site, if one is running. */
  sessionJobSite?: { id: string; name: string };
  /** Employee time zone (the report's day). */
  timeZone?: string;
}

/**
 * Home, for supervisors: "Today's site report" for the job site they work at (the open session's, else the one
 * assigned today), with its state. Tapping opens it, starting the draft first when there is none.
 */
export function SiteReportHomeCard({ sessionJobSite, timeZone }: SiteReportHomeCardProps) {
  const allowed = useCanWriteSiteReports();
  const { sites } = useMyJobSites();
  const assigned = sites.find((site) => site.assignedToday);
  const jobSite = sessionJobSite ?? (assigned ? { id: assigned.id, name: assigned.name } : undefined);
  if (!allowed || !jobSite) return null;
  return <TodayReportCard jobSite={jobSite} timeZone={timeZone} />;
}

function TodayReportCard({
  jobSite,
  timeZone,
}: {
  jobSite: { id: string; name: string };
  timeZone?: string;
}) {
  const theme = useTheme();
  const client = useQueryClient();
  const userId = useCurrentUser()?.id;
  const { t, i18n } = useTranslation('siteReports');
  const describeError = useErrorMessage();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const online = useOfflineStore((s) => s.online);
  const date = zonedIsoDate(new Date(), timeZone);
  const day = useSiteReportForDay(jobSite.id, date);
  const [opening, setOpening] = useState(false);
  const report = day.data ?? null;
  const chip = reportChip(report?.status ?? 'NOT_STARTED', language);

  const open = async () => {
    if (opening) return;
    if (report) {
      router.push({ pathname: '/site-reports/[id]', params: { id: report.id } });
      return;
    }
    if (!online) {
      showToast({ tone: 'info', message: t('new.offline') });
      return;
    }
    setOpening(true);
    try {
      const created = await createSiteReport({ jobSiteId: jobSite.id, date });
      client.setQueryData(siteReportKeys.detail(userId, created.id), created);
      void client.invalidateQueries({ queryKey: ['siteReports', userId] });
      router.push({ pathname: '/site-reports/[id]', params: { id: created.id } });
    } catch (error) {
      showToast({ tone: 'error', message: describeError(error) });
    } finally {
      setOpening(false);
    }
  };

  return (
    <Card
      onPress={() => void open()}
      accessibilityLabel={[t('home.title'), jobSite.name, day.isSuccess ? chip.label : null]
        .filter(Boolean)
        .join(', ')}
      testID="home-site-report"
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <Icon icon={ClipboardList} size={theme.size.iconMd} color={theme.colors.textSecondary} />
        <View style={[styles.texts, { gap: theme.space[6] }]}>
          <View style={{ gap: theme.space[2] }}>
            <Text variant="titleRow">{t('home.title')}</Text>
            <Text variant="bodyDefault" color="textSecondary" numberOfLines={2}>
              {jobSite.name}
            </Text>
          </View>
          {day.isSuccess ? (
            <StatusChip
              label={chip.label}
              tone={chip.tone}
              icon={chip.icon}
              testID="home-site-report-status"
            />
          ) : day.isPending && day.isFetching ? (
            // The chip's place while today's report is looked up, so the card does not grow afterwards.
            <SkeletonChip width={88} />
          ) : null}
        </View>
        {opening ? (
          <Spinner size={theme.size.iconMd} color={theme.colors.textSecondary} />
        ) : (
          <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1, alignItems: 'flex-start' },
});
