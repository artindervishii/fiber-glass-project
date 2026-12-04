import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import {
  CalendarDays,
  CircleAlert,
  CircleX,
  Clock,
  CloudCheck,
  Eye,
  Pencil,
  Phone,
  TriangleAlert,
} from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  Card,
  haptics,
  InlineBanner,
  ListGroup,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  StatusChip,
  Text,
} from '@/components';
import { correctionKeys, useCorrection, useCreateCorrection } from '@/features/corrections/api';
import { dayCorrectionState, proposalHighlight, requestAgainBody } from '@/features/corrections/requestAgain';
import type { TimeCorrection } from '@/features/corrections/types';
import { useMyProfile } from '@/features/profile/api';
import { formatDuration, formatTime, formatWeekdayDate, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useTimesheetDay } from './api';
import { DetailRow } from './components/DetailRow';
import { QueryView } from './components/QueryView';
import { usePullToRefresh } from './components/usePullToRefresh';
import { SessionTimeline } from './components/SessionTimeline';
import { leaveChip, OPEN_TOTAL, primaryStatus, statusChip, type DayChip } from './presentation';
import { timelineEntries } from './timeline';
import type { TimesheetDay } from './types';

/** One day: total, sessions with breaks and locations, flags and corrections (hours/day-details). */
export function DayDetailsScreen({ date }: { date: string }) {
  const router = useRouter();
  const theme = useTheme();
  const day = useTimesheetDay(date);
  const client = useQueryClient();
  const refresh = usePullToRefresh(() =>
    Promise.all([day.refetch(), client.invalidateQueries({ queryKey: correctionKeys.all })]),
  );
  return (
    <Screen
      header={<ScreenHeader title={formatWeekdayDate(parseLocalDate(date))} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="day-details"
    >
      <QueryView
        query={day}
        testID="day-details"
        loading={
          <View style={{ gap: theme.space[16] }}>
            <Skeleton height={94} radius={theme.radius.card} />
            <Skeleton height={220} radius={theme.radius.card} />
          </View>
        }
      >
        {(data) => <DayContent day={data} />}
      </QueryView>
    </Screen>
  );
}

function dayChip(day: TimesheetDay, t: TFunction<['hours', 'leave']>): DayChip {
  const status = primaryStatus(day.statuses);
  const open = day.sessions.some((s) => !s.endedAt) && day.kind === 'TODAY';
  if (open) return { label: t('hours:day.todayWorking'), tone: 'success', icon: Clock };
  if (status === 'MISSING_CLOCK_OUT' || status === 'INCOMPLETE')
    return { label: t('hours:status.INCOMPLETE'), tone: 'danger', icon: TriangleAlert };
  if (status) return statusChip(status, t);
  if (day.leave && day.sessions.length === 0) return leaveChip(day.leave.type, t);
  if (day.sessions.length === 0) {
    return day.dayType === 'HOLIDAY'
      ? { label: day.holidayName ?? t('hours:day.publicHoliday'), tone: 'neutral', icon: CalendarDays }
      : { label: t('hours:details.noTime'), tone: 'neutral', icon: CircleAlert };
  }
  return { label: t('hours:details.recordedSynced'), tone: 'success', icon: CloudCheck };
}

function DayContent({ day }: { day: TimesheetDay }) {
  const { t } = useTranslation(['hours', 'leave', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const profile = useMyProfile().data;
  const timeZone = day.timeZone;
  const { pending, rejected: rejectedRef } = dayCorrectionState(day.corrections);
  const rejected = useCorrection(rejectedRef?.id).data;
  const missing = day.statuses.includes('MISSING_CLOCK_OUT');
  const needsReview = day.statuses.includes('NEEDS_REVIEW');
  const inProgress = day.kind === 'TODAY' && day.sessions.some((s) => !s.endedAt);
  const chip = dayChip(day, t);
  const leaveOnly = Boolean(day.leave) && day.sessions.length === 0;
  const total = missing ? OPEN_TOTAL : formatDuration(leaveOnly ? day.creditedMinutes : day.workedMinutes);
  const supervisor = profile?.supervisor;
  const firstStart = day.sessions[0]?.startedAt;
  const missingSession = day.sessions.find((s) => s.flags.includes('MISSING_CLOCK_OUT') || !s.endedAt);
  const jobSites = [...new Set(day.sessions.map((s) => s.jobSite?.name).filter(Boolean))].join(', ');

  const targetSession = missingSession ?? day.sessions[0];
  const openForm = () =>
    router.push({
      pathname: '/hours/correction',
      params: {
        date: day.date,
        ...(missing ? { reason: 'FORGOT_TO_STOP' } : {}),
        ...(targetSession ? { sessionId: targetSession.id } : {}),
      },
    });

  return (
    <>
      {rejected && rejected.status === 'REJECTED' ? (
        <InlineBanner
          tone="danger"
          icon={CircleX}
          title={t('hours:details.rejectedTitle')}
          body={
            rejected.response
              ? t('hours:details.rejectedBody', {
                  name: rejected.decidedByName ?? rejected.reviewerName ?? t('hours:details.supervisor'),
                  response: rejected.response,
                })
              : t('hours:details.rejectedNoResponse')
          }
          testID="day-banner-rejected"
        />
      ) : pending ? (
        <InlineBanner
          tone="warning"
          icon={Clock}
          title={t('hours:details.pendingTitle')}
          body={t('hours:details.pendingBody', { name: supervisor?.name ?? t('hours:details.supervisor') })}
          testID="day-banner-pending"
        />
      ) : missing ? (
        <InlineBanner
          tone="danger"
          title={t('hours:details.missingTitle')}
          body={
            firstStart
              ? t('hours:details.missingBody', { time: formatTime(firstStart, timeZone) })
              : t('hours:details.missingBodyNoStart')
          }
          testID="day-banner-missing"
        />
      ) : needsReview ? (
        <InlineBanner
          tone="info"
          icon={Eye}
          title={t('hours:details.reviewTitle')}
          body={t('hours:details.reviewBody')}
          testID="day-banner-review"
        />
      ) : null}

      <Card>
        <View style={[styles.totalRow, { gap: theme.space[12] }]}>
          <View style={[styles.flex, { gap: theme.space[2] }]}>
            <Text variant="labelCaption" color="textTertiary">
              {leaveOnly ? t('hours:details.creditedLeave') : t('hours:details.totalWorked')}
            </Text>
            <Text
              variant="displayNumeral"
              color={missing ? 'textTertiary' : 'textPrimary'}
              testID="day-total"
            >
              {t('common:format.hoursValue', { value: total })}
            </Text>
          </View>
          <StatusChip {...chip} />
        </View>
      </Card>

      {day.sessions.length > 0 ? (
        <SessionTimeline
          entries={timelineEntries(day, {
            t,
            timeZone,
            rejectedEndAt: rejected?.status === 'REJECTED' ? rejected.requested.endAt : undefined,
          })}
        />
      ) : null}

      <ListGroup>
        {jobSites ? <DetailRow label={t('hours:details.jobSite')} value={jobSites} /> : null}
        {day.leave ? (
          <DetailRow label={t('hours:details.leave')} value={t(`leave:type.${day.leave.type}`)} />
        ) : null}
        {day.dayType === 'HOLIDAY' ? (
          <DetailRow
            label={t('hours:details.holiday')}
            value={day.holidayName ?? t('hours:day.publicHoliday')}
          />
        ) : null}
        {day.sessions.length > 0 ? (
          <DetailRow
            label={t('hours:details.breakTotal')}
            value={t('common:format.hoursValue', { value: formatDuration(day.breakMinutes) })}
          />
        ) : null}
        <DetailRow
          label={t('hours:details.target')}
          value={t('common:format.hoursValue', { value: formatDuration(day.targetMinutes) })}
        />
        {day.overtimeMinutes > 0 ? (
          <DetailRow
            label={t('hours:details.overtime')}
            value={t('hours:summary.plusValue', { value: formatDuration(day.overtimeMinutes) })}
          />
        ) : null}
      </ListGroup>

      <DayActions
        day={day}
        rejected={rejected?.status === 'REJECTED' ? rejected : undefined}
        pendingId={pending?.id}
        prominent={missing || day.statuses.includes('INCOMPLETE')}
        hidden={inProgress || day.kind === 'FUTURE' || leaveOnly}
        supervisorName={supervisor?.name}
        supervisorPhone={supervisor?.phone}
        onOpenForm={openForm}
      />
    </>
  );
}

function DayActions({
  day,
  rejected,
  pendingId,
  prominent,
  hidden,
  supervisorName,
  supervisorPhone,
  onOpenForm,
}: {
  day: TimesheetDay;
  rejected?: TimeCorrection;
  pendingId?: string;
  prominent: boolean;
  hidden: boolean;
  supervisorName?: string;
  supervisorPhone?: string;
  onOpenForm: () => void;
}) {
  const { t } = useTranslation('hours');
  const theme = useTheme();
  const router = useRouter();
  const create = useCreateCorrection();
  const message = useErrorMessage();

  if (hidden) return null;

  if (pendingId) {
    return (
      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        <AppButton
          label={t('details.viewRequest')}
          variant="secondary"
          onPress={() => router.push({ pathname: '/hours/corrections/[id]', params: { id: pendingId } })}
          testID="day-view-request"
        />
      </View>
    );
  }

  const call =
    supervisorPhone && supervisorName ? (
      <AppButton
        label={t('details.call', { name: supervisorName })}
        variant="secondary"
        icon={Phone}
        onPress={() => void Linking.openURL(`tel:${supervisorPhone}`)}
        testID="day-call-supervisor"
      />
    ) : null;

  if (rejected) {
    const body = requestAgainBody(rejected);
    const highlight = proposalHighlight(rejected.reviewerProposal);
    const label = highlight
      ? t('details.requestAgainWith', {
          value:
            highlight.kind === 'time'
              ? formatTime(highlight.instant, day.timeZone)
              : t('details.breakValue', { value: formatDuration(highlight.minutes) }),
        })
      : t('details.requestCorrection');
    return (
      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        <AppButton
          label={label}
          loading={create.isPending}
          onPress={async () => {
            if (!body) {
              onOpenForm();
              return;
            }
            try {
              const created = await create.mutateAsync(body);
              haptics.success();
              router.replace({ pathname: '/hours/corrections/[id]', params: { id: created.id, sent: '1' } });
            } catch (error) {
              haptics.warning();
              showToast({ message: message(error), tone: 'error' });
            }
          }}
          testID="day-request-again"
        />
        {call ?? (
          <AppButton
            label={t('details.requestCorrection')}
            variant="secondary"
            icon={Pencil}
            onPress={onOpenForm}
          />
        )}
      </View>
    );
  }

  return (
    <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
      <AppButton
        label={t('details.requestCorrection')}
        icon={Pencil}
        variant={prominent ? 'primary' : 'secondary'}
        onPress={onOpenForm}
        testID="day-request-correction"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  totalRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  footer: { marginTop: 'auto' },
});
