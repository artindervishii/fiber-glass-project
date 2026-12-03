import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  ConfirmDialog,
  haptics,
  ListGroup,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  Text,
} from '@/components';
import { useEmployeeTimeZone } from '@/features/hours/api';
import { DetailRow } from '@/features/hours/components/DetailRow';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { ResultHeader } from '@/features/hours/components/ResultHeader';
import { formatDateTime } from '@/features/hours/datetime';
import { requestStatusChip } from '@/features/hours/presentation';
import { PushSoftPrompt } from '@/features/notifications/PushSoftPrompt';
import { formatDuration, formatTime, formatWeekdayDate, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useCancelCorrection, useCorrection } from './api';
import { ApprovalSteps, type ApprovalStep } from './components/ApprovalSteps';
import type { TimeCorrection } from './types';

/**
 * A correction request and where it stands. Right after sending (`sent`) it is the result screen of
 * hours/correction-submitted; from a notification it shows the decision.
 */
export function CorrectionStatusScreen({ id, sent }: { id: string; sent: boolean }) {
  const { t } = useTranslation('corrections');
  const router = useRouter();
  const theme = useTheme();
  const correction = useCorrection(id);
  const refresh = usePullToRefresh(() => correction.refetch());
  return (
    <Screen
      header={sent ? undefined : <ScreenHeader title={t('status.title')} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="correction-status"
    >
      <QueryView
        query={correction}
        testID="correction-status"
        loading={
          <View style={{ gap: theme.space[16] }}>
            <Skeleton height={158} radius={theme.radius.card} />
            <Skeleton height={228} radius={theme.radius.card} />
          </View>
        }
      >
        {(data) => <CorrectionStatus correction={data} sent={sent} />}
      </QueryView>
    </Screen>
  );
}

function steps(correction: TimeCorrection, t: TFunction<'corrections'>, tz?: string): ApprovalStep[] {
  const reviewer = correction.reviewerName ?? t('status.yourSupervisor');
  const submitted: ApprovalStep = {
    key: 'submitted',
    state: 'done',
    title: t('status.submitted'),
    caption: formatDateTime(correction.submittedAt, { timeZone: tz }),
  };
  switch (correction.status) {
    case 'PENDING':
      return [
        submitted,
        {
          key: 'waiting',
          state: 'current',
          title: t('status.waiting'),
          caption: t('status.waitingCaption', { name: reviewer }),
        },
        {
          key: 'decision',
          state: 'upcoming',
          title: t('status.decision'),
          caption: t('status.decisionCaption'),
        },
      ];
    case 'CANCELLED':
      return [submitted, { key: 'decision', state: 'failed', title: t('status.cancelled') }];
    default: {
      const approved = correction.status === 'APPROVED';
      const name = correction.decidedByName ?? reviewer;
      const when = correction.decidedAt ? formatDateTime(correction.decidedAt, { timeZone: tz }) : undefined;
      return [
        submitted,
        {
          key: 'decision',
          state: approved ? 'done' : 'failed',
          title: t(approved ? 'status.approvedBy' : 'status.rejectedBy', { name }),
          caption: [when, correction.response].filter(Boolean).join(' · ') || undefined,
        },
      ];
    }
  }
}

function CorrectionStatus({ correction, sent }: { correction: TimeCorrection; sent: boolean }) {
  const { t } = useTranslation(['corrections', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const tz = useEmployeeTimeZone();
  const cancel = useCancelCorrection();
  const message = useErrorMessage();
  const [confirming, setConfirming] = useState(false);
  const { requested } = correction;
  const range =
    requested.startAt && requested.endAt
      ? `${formatTime(requested.startAt, tz)} – ${formatTime(requested.endAt, tz)}`
      : requested.endAt
        ? formatTime(requested.endAt, tz)
        : undefined;
  const date = parseLocalDate(correction.date);
  const dayFirst = !sent && correction.status !== 'PENDING';
  const openDay = () => router.push({ pathname: '/hours/day/[date]', params: { date: correction.date } });

  return (
    <>
      {sent ? (
        <ResultHeader
          title={t('status.sentTitle')}
          subtitle={`${formatWeekdayDate(date)} ${date.getFullYear()}`}
          testID="correction-sent"
        />
      ) : (
        <Text variant="headingTitle">{formatWeekdayDate(date)}</Text>
      )}
      <ListGroup>
        {range ? <DetailRow label={t('status.requestedTimes')} value={range} /> : null}
        {requested.breakMinutes !== undefined ? (
          <DetailRow
            label={t('form.break')}
            value={t('form.breakValue', { value: formatDuration(requested.breakMinutes) })}
          />
        ) : null}
        {correction.requestedWorkedMinutes !== undefined ? (
          <DetailRow
            label={t('status.newTotal')}
            value={t('common:format.hoursValue', {
              value: formatDuration(correction.requestedWorkedMinutes),
            })}
            emphasis
            testID="correction-new-total"
          />
        ) : null}
        <DetailRow label={t('form.reason')} value={t(`corrections:reason.${correction.reasonCode}`)} />
      </ListGroup>
      <ApprovalSteps
        title={t('status.approvalStatus')}
        status={requestStatusChip(correction.status)}
        steps={steps(correction, t, tz)}
      />
      {correction.status === 'PENDING' ? (
        <Text variant="labelCaption" color="textTertiary">
          {t('status.unchangedUntilApproved')}
        </Text>
      ) : null}
      {sent ? <PushSoftPrompt context="correction" /> : null}

      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        {/* A decision opened from a notification leads to the day (where "Request again" is). */}
        <AppButton
          label={t(dayFirst ? 'status.viewDay' : 'status.backToHours')}
          onPress={dayFirst ? openDay : () => router.dismissTo('/hours')}
          testID={dayFirst ? 'correction-view-day' : 'correction-back-to-hours'}
        />
        <AppButton
          label={t(dayFirst ? 'status.backToHours' : 'status.viewDay')}
          variant="text"
          onPress={dayFirst ? () => router.dismissTo('/hours') : openDay}
          testID={dayFirst ? 'correction-back-to-hours' : 'correction-view-day'}
        />
        {!sent && correction.status === 'PENDING' ? (
          <AppButton
            label={t('status.cancel')}
            variant="destructive-outline"
            onPress={() => setConfirming(true)}
            testID="correction-cancel"
          />
        ) : null}
      </View>

      <ConfirmDialog
        visible={confirming}
        tone="danger"
        icon={null}
        title={t('status.cancelTitle')}
        body={t('status.cancelBody')}
        confirmLabel={t('status.cancel')}
        cancelLabel={t('status.keep')}
        confirming={cancel.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          try {
            await cancel.mutateAsync(correction.id);
            haptics.success();
            setConfirming(false);
            showToast({ message: t('status.cancelled'), tone: 'success' });
          } catch (error) {
            haptics.warning();
            setConfirming(false);
            showToast({ message: message(error), tone: 'error' });
          }
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  footer: { marginTop: 'auto' },
});
