import { router } from 'expo-router';
import { Check, CircleAlert, Clock, CloudCheck, Eye, RefreshCw, TriangleAlert } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import {
  AppButton,
  Icon,
  ListGroup,
  Screen,
  ScreenHeader,
  StatusChip,
  Text,
  type LucideIcon,
  type StatusChipProps,
} from '@/components';
import { ApiError, useErrorMessage, type ApiErrorCode } from '@/api';
import { useEmployeeTimeZone } from '@/features/attendance/useAttendanceModel';
import { useNow } from '@/features/attendance/useNow';
import { isoDateInZone } from '@/features/attendance/derive';
import { useMyProfile } from '@/features/profile/api';
import { formatTime, formatWeekdayShortDate, parseLocalDate } from '@/i18n/format';
import { useOfflineStore } from '@/offline/store';
import { requestSync, retryFailedSync } from '@/offline/sync';
import { useTheme } from '@/theme';

import { buildSyncSections, type RowStatus, type SyncRow } from './syncRows';

const CHIPS: Record<
  RowStatus,
  {
    tone: StatusChipProps['tone'];
    icon: StatusChipProps['icon'];
    key: 'waiting' | 'sending' | 'synced' | 'failed' | 'rejected' | 'review';
  }
> = {
  waiting: { tone: 'neutral', icon: Clock, key: 'waiting' },
  sending: { tone: 'neutral', icon: RefreshCw, key: 'sending' },
  synced: { tone: 'success', icon: Check, key: 'synced' },
  failed: { tone: 'danger', icon: TriangleAlert, key: 'failed' },
  rejected: { tone: 'danger', icon: CircleAlert, key: 'rejected' },
  review: { tone: 'warning', icon: Eye, key: 'review' },
};

/** "Sync status" (design/screens/offline-sync/sync-pending, sync-successful, sync-failed). */
export function SyncStatusScreen() {
  const theme = useTheme();
  const { t } = useTranslation('sync');
  const errorText = useErrorMessage();
  const timeZone = useEmployeeTimeZone();
  const profile = useMyProfile();
  const { events, online, syncing, lastOutcome, lastSyncAtMs } = useOfflineStore(
    useShallow((s) => ({
      events: s.events,
      online: s.online,
      syncing: s.syncing,
      lastOutcome: s.lastOutcome,
      lastSyncAtMs: s.lastSyncAtMs,
    })),
  );
  const [retrying, setRetrying] = useState(false);
  const nowMs = useNow(60_000);
  const today = isoDateInZone(nowMs, timeZone);
  const sections = useMemo(() => buildSyncSections(events, today, timeZone), [events, today, timeZone]);

  const time = (ms: number) => formatTime(ms, timeZone);
  const dayLabel = (date: string) => formatWeekdayShortDate(parseLocalDate(date));
  const when = (ms: number) => {
    const date = isoDateInZone(ms, timeZone);
    if (date === today) return t('when.today', { time: time(ms) });
    if (date === isoDateInZone(nowMs - 86_400_000, timeZone)) return t('when.yesterday', { time: time(ms) });
    return t('when.date', { date: dayLabel(date), time: time(ms) });
  };

  const failedRows = sections.unsent.filter((r) => r.status === 'failed');
  const failed = failedRows.length > 0;
  const pending = sections.unsent.length;
  const failedEvents = events.filter((e) => e.status === 'FAILED');
  const attempts = failedEvents.reduce((max, e) => Math.max(max, e.attempts), 0);
  const lastAttempt = failedEvents.reduce((max, e) => Math.max(max, e.lastAttemptAtMs ?? 0), 0);
  const reference = failedEvents.find((e) => e.errorReference)?.errorReference;
  const support = profile.data?.company;

  let summaryIcon: { icon: LucideIcon; color: string };
  let title: string;
  let body: string;
  if (failed) {
    summaryIcon = { icon: TriangleAlert, color: theme.colors.statusDangerText };
    title = t('failed.title');
    body = t('failed.body');
  } else if (pending > 0) {
    summaryIcon = { icon: RefreshCw, color: theme.colors.textSecondary };
    title = t('pending.title', { count: pending });
    body = online ? t('pending.bodyOnline') : t('pending.body');
  } else if (sections.attention.length > 0) {
    summaryIcon = { icon: CircleAlert, color: theme.colors.statusWarningText };
    title = t('attention.title');
    body = t('attention.body');
  } else {
    summaryIcon = { icon: CloudCheck, color: theme.colors.statusSuccessText };
    title = t('synced.title');
    body = lastSyncAtMs ? t('synced.body', { when: when(lastSyncAtMs) }) : t('synced.bodyNever');
  }

  const rowTitle = (row: SyncRow): string => {
    if (row.kind === 'day') return dayLabel(row.date);
    if (row.kind === 'break')
      return t('row.break', { start: time(row.atMs), end: time(row.endMs ?? row.atMs) });
    switch (row.type) {
      case 'WORK_START':
        return t('row.start', { time: time(row.atMs) });
      case 'WORK_STOP':
        return t('row.stop', { time: time(row.atMs) });
      case 'BREAK_START':
        return t('row.breakStarted', { time: time(row.atMs) });
      case 'BREAK_END':
        return t('row.breakEnded', { time: time(row.atMs) });
      case 'VOID':
        return t('row.void', { time: time(row.atMs) });
      default:
        return t('row.limitConfirmed', { time: time(row.atMs) });
    }
  };

  const rowCaption = (row: SyncRow): string => {
    if (row.kind === 'day') return t('row.dayCaption', { time: row.syncedAtMs ? time(row.syncedAtMs) : '' });
    if (row.resultCode && (row.status === 'rejected' || row.status === 'review')) {
      // The verdict code comes from the server's ErrorCode enum.
      const verdict = new ApiError({ kind: 'http', status: 422, code: row.resultCode as ApiErrorCode });
      return `${dayLabel(row.date)} · ${errorText(verdict)}`;
    }
    if (row.withoutLocation) {
      // "Flagged for review" only when the server said so.
      return row.status === 'review'
        ? t('row.noLocation', { date: dayLabel(row.date) })
        : t('row.noLocationAccepted', { date: dayLabel(row.date) });
    }
    return row.jobSiteName
      ? t('row.withSite', { date: dayLabel(row.date), site: row.jobSiteName })
      : dayLabel(row.date);
  };

  const renderRows = (rows: SyncRow[]) =>
    rows.map((row) => {
      const chip = CHIPS[row.status];
      return (
        <View
          key={row.key}
          style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[12] }]}
          testID={`sync-row-${row.key}`}
        >
          <View style={styles.flex}>
            <Text variant="bodyStrong">{rowTitle(row)}</Text>
            <Text variant="labelCaption" color="textTertiary">
              {rowCaption(row)}
            </Text>
            {row.type === 'WORK_STOP' && row.status === 'rejected' ? (
              // E.g. the server already ended the session at midnight: fix the day by correction.
              <AppButton
                label={t('row.requestCorrection')}
                variant="text"
                size="compact"
                fullWidth={false}
                style={styles.rowAction}
                testID={`sync-correct-${row.key}`}
                onPress={() =>
                  router.push({
                    pathname: '/hours/correction',
                    params: { date: row.sessionDate ?? row.date, reason: 'FORGOT_TO_STOP' },
                  })
                }
              />
            ) : null}
          </View>
          <StatusChip tone={chip.tone} icon={chip.icon} label={t(`status.${chip.key}`)} />
        </View>
      );
    });

  const footerLine = failed
    ? [
        t('footer.failed', { count: attempts, time: lastAttempt ? time(lastAttempt) : '' }),
        reference ? t('footer.reference', { reference }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : !online
      ? lastSyncAtMs
        ? t('footer.offline', { when: when(lastSyncAtMs) })
        : t('footer.offlineNever')
      : lastSyncAtMs
        ? t('footer.lastSync', { when: when(lastSyncAtMs) })
        : null;

  const contact = support?.supportPhone
    ? `tel:${support.supportPhone.replace(/\s+/g, '')}`
    : support?.supportEmail
      ? `mailto:${support.supportEmail}`
      : null;

  const retry = async () => {
    setRetrying(true);
    try {
      await (failed ? retryFailedSync() : requestSync('manual'));
    } finally {
      setRetrying(false);
    }
  };

  return (
    <Screen
      testID="sync-status"
      header={
        <ScreenHeader
          title={t('title')}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      }
      footerMode="pinned"
      footer={
        <View style={{ gap: theme.space[12] }}>
          {footerLine && !failed ? (
            <Text variant="labelCaption" color="textTertiary" style={styles.center}>
              {footerLine}
            </Text>
          ) : null}
          {failed ? (
            <>
              <AppButton
                label={t('tryAgain')}
                icon={RefreshCw}
                loading={retrying || syncing}
                onPress={retry}
                testID="sync-retry"
              />
              {contact ? (
                <AppButton
                  label={t('contactSupport')}
                  variant="text"
                  onPress={() => void Linking.openURL(contact)}
                />
              ) : null}
            </>
          ) : (
            <AppButton
              label={t('syncNow')}
              variant="secondary"
              icon={RefreshCw}
              disabled={!online}
              loading={retrying || (syncing && online)}
              loadingLabel={t('syncing')}
              onPress={retry}
              testID="sync-now"
            />
          )}
        </View>
      }
    >
      <View style={[styles.summary, { gap: theme.space[12] }]}>
        <View style={{ height: theme.text.headingH2.style.lineHeight, justifyContent: 'center' }}>
          <Icon icon={summaryIcon.icon} size={theme.size.icon} color={summaryIcon.color} />
        </View>
        <View style={styles.flex}>
          <Text variant="headingH2" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="bodyDefault" color="textSecondary">
            {body}
          </Text>
        </View>
      </View>
      {sections.unsent.length > 0 ? (
        <ListGroup title={failed ? t('section.notSent') : t('section.onDevice')}>
          {renderRows(sections.unsent)}
        </ListGroup>
      ) : null}
      {failed && footerLine ? (
        <Text variant="labelCaption" color="textTertiary">
          {footerLine}
        </Text>
      ) : null}
      {sections.attention.length > 0 ? (
        <ListGroup title={t('section.attention')}>{renderRows(sections.attention)}</ListGroup>
      ) : null}
      {sections.sent.length > 0 ? (
        <ListGroup title={t('section.sent')}>{renderRows(sections.sent)}</ListGroup>
      ) : null}
      {lastOutcome?.kind === 'failed' && !failed && pending > 0 ? (
        <Text variant="labelCaption" color="textTertiary">
          {errorText(lastOutcome.error)}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  rowAction: { alignSelf: 'flex-start' },
});
