import { useRouter } from 'expo-router';
import { CloudOff, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  ConfirmDialog,
  haptics,
  IconTile,
  InlineBanner,
  ListGroup,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  StatusChip,
  Text,
} from '@/components';
import { DetailRow } from '@/features/hours/components/DetailRow';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { formatDateTime } from '@/features/hours/datetime';
import { requestStatusChip } from '@/features/hours/presentation';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { formatShortDate, formatWeekdayShortDate, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useCancelLeaveRequest, useLeaveRequest } from './api';
import { isPdf } from './certificates/fileRules';
import { useCertificateActions, useCertificateEntries } from './certificates/hooks';
import { useCertificatePicker } from './certificates/useCertificatePicker';
import { clearViewedDocuments, openDocument } from './certificates/viewer';
import { CertificateNeededCard, DocumentsCard } from './components/CertificateBlocks';
import { CertificateEntryCard } from './components/CertificateEntryCard';
import { FileSourceSheet } from './components/FileSourceSheet';
import { NoteCard, ResponseCard } from './components/ResponseCard';
import { certificateSentCaption, formatDateRange, leaveTypeIcon, newestDocument } from './presentation';
import type { LeaveDocument, LeaveRequest } from './types';

/** One leave request: pending, approved, rejected, sick with certificate (leave/details-*, field/*). */
export function LeaveDetailsScreen({ id }: { id: string }) {
  const { t } = useTranslation('leave');
  const router = useRouter();
  const theme = useTheme();
  const request = useLeaveRequest(id);
  const refresh = usePullToRefresh(() => request.refetch());
  // Viewed medical documents never outlive the screen.
  useEffect(() => () => clearViewedDocuments(), []);
  return (
    <Screen
      header={<ScreenHeader title={t('details.title')} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="leave-details"
    >
      <QueryView
        query={request}
        testID="leave-details"
        loading={
          <View style={{ gap: theme.space[16] }}>
            <Skeleton height={48} />
            <Skeleton height={220} radius={theme.radius.card} />
          </View>
        }
      >
        {(data) => <LeaveDetails request={data} />}
      </QueryView>
    </Screen>
  );
}

function LeaveDetails({ request }: { request: LeaveRequest }) {
  const { t, i18n } = useTranslation(['leave', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const message = useErrorMessage();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const profile = useMyProfile().data;
  const timeZone = profile?.timeZone;
  const cancel = useCancelLeaveRequest();
  const [confirming, setConfirming] = useState(false);
  const queued = useCertificateEntries(request.id);
  const certificates = useCertificateActions();
  const picker = useCertificatePicker((file) => certificates.add(file, request.id));

  const icon = leaveTypeIcon(request.type);
  const typeLabel = t(`leave:type.${request.type}`);
  const dates = formatDateRange(request.startDate, request.endDate, { withYear: true, language });
  const reviewer = request.decidedByName ?? request.reviewerName ?? profile?.supervisor?.name;
  const supervisorPhone = profile?.supervisor?.phone;
  const needsCertificate =
    request.certificateRequired &&
    request.documents.length === 0 &&
    queued.length === 0 &&
    request.status !== 'CANCELLED';
  const dueOn = request.certificateDueOn
    ? formatWeekdayShortDate(parseLocalDate(request.certificateDueOn), language)
    : null;
  const pending = request.status === 'PENDING';
  const confirmed = pending && request.certificateRequired;
  const newest = newestDocument(request.documents);
  const waitingOffline = queued.some(
    (entry) => entry.status === 'failed' && !entry.errorCode?.startsWith('DOCUMENT_'),
  );

  const view = async (document: LeaveDocument) => {
    try {
      await openDocument(document);
    } catch (error) {
      showToast({ tone: 'error', message: message(error) });
    }
  };

  return (
    <>
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <IconTile icon={icon.icon} background={icon.background} color={icon.color} size={48} />
        <View style={styles.flex}>
          <Text variant="headingH2" accessibilityRole="header">
            {typeLabel}
          </Text>
          <Text variant="labelCaption" color="textTertiary">
            {t('leave:details.number', { number: request.requestNumber })}
          </Text>
        </View>
        <StatusChip {...requestStatusChip(request.status)} testID="leave-status" />
      </View>

      {needsCertificate ? (
        <CertificateNeededCard
          dueOn={dueOn}
          onTakePhoto={picker.takePhoto}
          onChooseFile={picker.chooseFile}
        />
      ) : null}
      {queued.map((entry) => (
        <CertificateEntryCard
          key={entry.id}
          entry={entry}
          onRetry={certificates.retry}
          onRemove={(entryId) => certificates.remove([entryId])}
        />
      ))}
      {waitingOffline ? (
        <InlineBanner
          tone="offline"
          icon={CloudOff}
          title={t('leave:certificate.keptOnDevice')}
          testID="certificate-offline"
        />
      ) : null}
      {request.documents.length > 0 ? (
        <DocumentsCard
          documents={request.documents}
          confirmed={confirmed}
          sentCaption={
            confirmed && newest
              ? certificateSentCaption(newest.uploadedAt, reviewer, { timeZone, language })
              : undefined
          }
          onView={(document) => void view(document)}
          onRetake={pending && newest && !isPdf(newest.contentType) ? picker.takePhoto : undefined}
          onAddPage={pending ? picker.chooseFile : undefined}
        />
      ) : null}

      <ListGroup testID="leave-summary">
        <DetailRow label={t('leave:details.dates')} value={dates} />
        <DetailRow label={t('leave:details.workingDays')} value={String(request.workingDays)} />
        {request.unpaidDays > 0 ? (
          <DetailRow label={t('leave:details.unpaidDays')} value={String(request.unpaidDays)} />
        ) : null}
        <DetailRow
          label={t('leave:details.submitted')}
          value={formatDateTime(request.submittedAt, { timeZone, language })}
        />
        {request.decidedAt ? (
          <DetailRow
            label={t('leave:details.decision')}
            value={formatDateTime(request.decidedAt, { timeZone, language })}
          />
        ) : request.status === 'PENDING' && reviewer ? (
          <DetailRow label={t('leave:details.reviewer')} value={reviewer} />
        ) : null}
      </ListGroup>

      {request.note ? (
        <NoteCard title={t('leave:details.note')} body={request.note} testID="leave-note" />
      ) : null}
      <ResponseCard
        status={request.status}
        reviewerName={request.decidedByName ?? request.reviewerName}
        reviewerJobTitle={request.reviewerJobTitle}
        response={request.response}
      />

      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        {request.status === 'REJECTED' ? (
          <>
            <AppButton
              label={t('leave:details.requestOtherDates')}
              onPress={() => router.replace({ pathname: '/leave/new', params: { type: request.type } })}
              testID="leave-request-other-dates"
            />
            {reviewer && supervisorPhone ? (
              <AppButton
                label={t('leave:details.call', { name: reviewer })}
                variant="text"
                icon={Phone}
                onPress={() => void Linking.openURL(`tel:${supervisorPhone}`)}
                testID="leave-call"
              />
            ) : null}
          </>
        ) : request.cancellable ? (
          <>
            <AppButton
              label={t('leave:details.cancel')}
              variant="destructive-outline"
              onPress={() => setConfirming(true)}
              testID="leave-cancel"
            />
            <Text variant="labelCaption" color="textTertiary" align="center">
              {request.status === 'APPROVED' && request.cancellableUntil
                ? t('leave:details.cancellableUntil', {
                    date: formatShortDate(parseLocalDate(request.cancellableUntil), language),
                  })
                : t('leave:details.cancellablePending')}
            </Text>
          </>
        ) : request.status === 'PENDING' ? (
          reviewer ? (
            <Text variant="labelCaption" color="textTertiary" align="center">
              {t('leave:details.reviewedBy', { name: reviewer })}
            </Text>
          ) : null
        ) : (
          <Text variant="labelCaption" color="textTertiary" align="center">
            {t('leave:details.closed')}
          </Text>
        )}
        {needsCertificate || queued.length > 0 ? (
          <Text variant="labelCaption" color="textTertiary" align="center">
            {t('leave:certificate.noSignalHint')}
          </Text>
        ) : null}
      </View>

      <ConfirmDialog
        visible={confirming}
        tone="danger"
        icon={null}
        title={t('leave:details.cancelTitle')}
        body={t('leave:details.cancelBody', {
          type: typeLabel,
          dates,
          count: request.workingDays,
          name: reviewer ?? t('leave:details.yourSupervisor'),
        })}
        confirmLabel={t('leave:details.cancel')}
        cancelLabel={t('leave:details.keep')}
        confirming={cancel.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          try {
            await cancel.mutateAsync(request.id);
            haptics.success();
            setConfirming(false);
            showToast({ tone: 'success', message: t('leave:details.cancelled') });
            router.back();
          } catch (error) {
            haptics.warning();
            setConfirming(false);
            showToast({ tone: 'error', message: message(error) });
          }
        }}
      />
      <FileSourceSheet {...picker.sourceSheet} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  footer: { marginTop: 'auto' },
});
