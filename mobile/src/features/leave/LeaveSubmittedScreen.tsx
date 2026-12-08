import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, Card, ListGroup, Screen, StatusChip, Text } from '@/components';
import { DetailRow } from '@/features/hours/components/DetailRow';
import { QueryView } from '@/features/hours/components/QueryView';
import { ResultHeader } from '@/features/hours/components/ResultHeader';
import { requestStatusChip } from '@/features/hours/presentation';
import { PushSoftPrompt } from '@/features/notifications/PushSoftPrompt';
import { initials } from '@/features/profile/components/ProfileCard';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { useLeaveRequest } from './api';
import { LeaveSubmittedSkeleton } from './components/LeaveSkeletons';
import { formatDateRange } from './presentation';
import type { LeaveRequest } from './types';

const AVATAR = 36;

/** Result after sending a leave request (leave/request-submitted). */
export function LeaveSubmittedScreen({ id }: { id: string }) {
  const { t } = useTranslation('leave');
  const request = useLeaveRequest(id);
  return (
    <Screen testID="leave-sent">
      <QueryView
        query={request}
        testID="leave-sent"
        loading={
          <>
            <ResultHeader title={t('sent.title')} subtitle={t('sent.subtitle')} />
            <LeaveSubmittedSkeleton />
          </>
        }
      >
        {(data) => <Submitted request={data} />}
      </QueryView>
    </Screen>
  );
}

function Submitted({ request }: { request: LeaveRequest }) {
  const { t, i18n } = useTranslation('leave');
  const theme = useTheme();
  const router = useRouter();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const reviewer = request.reviewerName;
  return (
    <>
      <ResultHeader title={t('sent.title')} subtitle={t('sent.subtitle')} />
      <ListGroup>
        <DetailRow label={t('sent.type')} value={t(`type.${request.type}`)} />
        <DetailRow
          label={t('details.dates')}
          value={formatDateRange(request.startDate, request.endDate, { withYear: true, language })}
        />
        <DetailRow label={t('details.workingDays')} value={String(request.workingDays)} />
        {request.unpaidDays > 0 ? (
          <DetailRow label={t('details.unpaidDays')} value={String(request.unpaidDays)} />
        ) : null}
        <DetailRow label={t('sent.status')} value={<StatusChip {...requestStatusChip(request.status)} />} />
      </ListGroup>
      <Card>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          {reviewer ? (
            <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceBrand }]}>
              <Text variant="labelSection" color="textOnBrand">
                {initials(reviewer)}
              </Text>
            </View>
          ) : null}
          <View style={styles.flex}>
            <Text variant="titleRow">
              {reviewer ? t('sent.reviewedBy', { name: reviewer }) : t('sent.reviewedBySupervisor')}
            </Text>
            <Text variant="labelCaption" color="textSecondary">
              {t('sent.reviewBody')}
            </Text>
          </View>
        </View>
      </Card>
      <PushSoftPrompt context="leave" />
      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        <AppButton
          label={t('sent.backToLeave')}
          onPress={() => router.dismissTo('/leave')}
          testID="leave-back"
        />
        <AppButton
          label={t('sent.viewRequest')}
          variant="text"
          onPress={() => router.replace({ pathname: '/leave/[id]', params: { id: request.id } })}
          testID="leave-view-request"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { marginTop: 'auto' },
});
