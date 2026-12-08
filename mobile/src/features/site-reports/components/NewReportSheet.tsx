import { useQueryClient } from '@tanstack/react-query';
import { CloudOff, MapPin } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  BottomSheet,
  ChoiceChip,
  EmptyState,
  InlineBanner,
  ListGroup,
  RadioRow,
  showToast,
  Skeleton,
  SkeletonGroup,
  SkeletonListGroup,
  SkeletonRow,
  SkeletonText,
  Text,
} from '@/components';
import { useMyJobSites } from '@/features/attendance/api';
import { useCurrentUser } from '@/features/auth';
import type { Language } from '@/i18n';
import { useOfflineStore } from '@/offline/store';
import { useTheme } from '@/theme';

import { createSiteReport, siteReportKeys } from '../api';
import { dayLabel, reportDays } from '../presentation';
import type { SiteReportResponse } from '../types';

export interface NewReportSheetProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (report: SiteReportResponse) => void;
  timeZone?: string;
  language?: Language;
}

/** "New report": an assigned job site and a day from today back to 7 days ago. Opens the existing one if any. */
export function NewReportSheet({ visible, onClose, onCreated, timeZone, language }: NewReportSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const describeError = useErrorMessage();
  const client = useQueryClient();
  const userId = useCurrentUser()?.id;
  const online = useOfflineStore((s) => s.online);
  const { sites, isLoading: sitesLoading } = useMyJobSites();
  const ordered = useMemo(
    () =>
      [...sites].sort(
        (a, b) => Number(b.assignedToday) - Number(a.assignedToday) || a.name.localeCompare(b.name),
      ),
    [sites],
  );
  const days = useMemo(() => (visible ? reportDays(new Date(), timeZone) : []), [visible, timeZone]);
  const today = days[0] ?? '';
  // Until something is picked: today, and the site assigned today (else the first). The list screen mounts the
  // sheet afresh for each "New report", so every opening starts from these.
  const [pickedSite, setSiteId] = useState<string | null>(null);
  const [pickedDate, setDate] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const siteId =
    pickedSite && ordered.some((site) => site.id === pickedSite)
      ? pickedSite
      : (ordered.find((site) => site.assignedToday)?.id ?? ordered[0]?.id ?? null);
  const date = pickedDate && days.includes(pickedDate) ? pickedDate : today;

  const create = async () => {
    if (!siteId || !date || creating) return;
    setCreating(true);
    try {
      const report = await createSiteReport({ jobSiteId: siteId, date });
      client.setQueryData(siteReportKeys.detail(userId, report.id), report);
      void client.invalidateQueries({ queryKey: siteReportKeys.list(userId) });
      void client.invalidateQueries({ queryKey: ['siteReports', userId, 'day'] });
      onCreated(report);
    } catch (error) {
      showToast({ tone: 'error', message: describeError(error) });
    } finally {
      setCreating(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      dismissible={!creating}
      title={t('new.title')}
      testID="site-report-new"
      footer={
        ordered.length > 0 ? (
          <AppButton
            label={t('new.open')}
            onPress={create}
            loading={creating}
            disabled={!online || !siteId || !date}
            testID="site-report-new-open"
          />
        ) : null
      }
    >
      {!online ? (
        <InlineBanner
          tone="offline"
          icon={CloudOff}
          title={t('new.offline')}
          testID="site-report-new-offline"
        />
      ) : null}
      {ordered.length === 0 && sitesLoading ? (
        <SkeletonGroup testID="site-report-new-loading">
          <SkeletonListGroup title titleWidth="30%">
            {[0, 1, 2].map((key) => (
              <SkeletonRow
                key={key}
                trailing={<Skeleton width={RADIO} height={RADIO} radius={theme.radius.full} />}
              >
                <SkeletonText variant="bodyStrong" width="50%" />
                <SkeletonText variant="labelCaption" width="35%" />
              </SkeletonRow>
            ))}
          </SkeletonListGroup>
        </SkeletonGroup>
      ) : ordered.length === 0 ? (
        <EmptyState icon={MapPin} title={t('new.noSites')} testID="site-report-new-empty" />
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={{ gap: theme.space[20] }}>
          <ListGroup title={t('new.jobSite')} testID="site-report-new-sites">
            {ordered.map((site) => (
              <RadioRow
                key={site.id}
                label={site.name}
                caption={site.project.name}
                selected={site.id === siteId}
                onPress={() => setSiteId(site.id)}
                testID={`site-report-new-site-${site.id}`}
              />
            ))}
          </ListGroup>
          <View style={{ gap: theme.space[8] }}>
            {/* Same look as the job-site group title above. */}
            <Text
              variant="labelGroup"
              color="textSecondary"
              accessibilityRole="header"
              style={{ paddingHorizontal: theme.space[4] }}
            >
              {t('new.date')}
            </Text>
            <View style={[styles.grid, { gap: theme.space[8] }]} accessibilityRole="radiogroup">
              {days.map((day) => (
                <View key={day} style={styles.cell}>
                  <ChoiceChip
                    label={dayLabel(day, today, language)}
                    selected={day === date}
                    onPress={() => setDate(day)}
                    testID={`site-report-new-day-${day}`}
                  />
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </BottomSheet>
  );
}

/** RadioRow's radio, at the trailing edge. */
const RADIO = 20;

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Two columns; the gap is taken from the half so they never wrap to one.
  cell: { flexBasis: '47%', flexGrow: 1 },
});
