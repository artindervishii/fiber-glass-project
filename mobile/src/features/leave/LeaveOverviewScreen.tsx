import { useRouter } from 'expo-router';
import { CalendarDays, Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AppButton, EmptyState, ListGroup, Screen, ScreenHeader, Skeleton, Text } from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { useToday } from '@/features/hours/useToday';
import { toIsoDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useLeaveBalance, useLeaveOverviewRequests } from './api';
import { BalanceHero } from './components/BalanceHero';
import { LeaveListRow } from './components/LeaveListRow';
import { historyRequests, upcomingRequests } from './presentation';
import type { LeaveRequest } from './types';

const HISTORY_PREVIEW = 3;

/** Leave tab: balance, New Request, upcoming and recent requests (leave/overview, leave/no-requests). */
export function LeaveOverviewScreen() {
  const { t } = useTranslation('leave');
  const theme = useTheme();
  const router = useRouter();
  const today = useToday();
  const balance = useLeaveBalance(today.getFullYear());
  const requests = useLeaveOverviewRequests();
  const refreshing = (balance.isRefetching || requests.isRefetching) && !balance.isPending;

  return (
    <Screen
      edges={['top']}
      header={<ScreenHeader title={t('title')} />}
      gap={theme.space[12]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void balance.refetch();
            void requests.refetch();
          }}
          tintColor={theme.colors.textSecondary}
          colors={[theme.colors.textPrimary]}
          progressBackgroundColor={theme.colors.surfaceRaised}
        />
      }
      testID="leave-overview"
    >
      <QueryView
        query={balance}
        loading={<Skeleton height={194} radius={theme.radius.hero} />}
        testID="leave-balance"
      >
        {(data) => <BalanceHero balance={data} />}
      </QueryView>
      <AppButton
        label={t('overview.newRequest')}
        icon={Plus}
        onPress={() => router.push('/leave/new')}
        testID="leave-new"
      />
      <QueryView
        query={requests}
        testID="leave-requests"
        loading={<Skeleton height={164} radius={theme.radius.card} />}
      >
        {(page) => (
          <RequestLists
            requests={page.items}
            todayIso={toIsoDate(today)}
            onOpen={(id) => router.push({ pathname: '/leave/[id]', params: { id } })}
            onSeeAll={() => router.push('/leave/history')}
          />
        )}
      </QueryView>
    </Screen>
  );
}

function RequestLists({
  requests,
  todayIso,
  onOpen,
  onSeeAll,
}: {
  requests: readonly LeaveRequest[];
  todayIso: string;
  onOpen: (id: string) => void;
  onSeeAll: () => void;
}) {
  const { t } = useTranslation('leave');
  const theme = useTheme();
  if (requests.length === 0) {
    return (
      <EmptyState
        variant="card"
        icon={CalendarDays}
        title={t('overview.emptyTitle')}
        body={t('overview.emptyBody')}
        testID="leave-empty"
      />
    );
  }
  const upcoming = upcomingRequests(requests, todayIso);
  const history = historyRequests(requests, todayIso);
  return (
    <>
      {upcoming.length > 0 ? (
        <ListGroup
          title={t('overview.upcoming')}
          testID="leave-upcoming"
          style={{ marginTop: theme.space[4] }}
        >
          {upcoming.map((request) => (
            <LeaveListRow key={request.id} request={request} onPress={onOpen} />
          ))}
        </ListGroup>
      ) : null}
      {history.length > 0 ? (
        <View style={{ gap: theme.space[8], marginTop: theme.space[4] }}>
          <View style={[styles.sectionRow, { paddingHorizontal: theme.space[4] }]}>
            <Text variant="labelGroup" color="textTertiary" accessibilityRole="header" style={styles.flex}>
              {t('overview.history')}
            </Text>
            <Pressable
              onPress={onSeeAll}
              accessibilityRole="button"
              hitSlop={theme.space[12]}
              testID="leave-see-all"
            >
              <Text variant="labelField" color="textAccent">
                {t('overview.seeAll')}
              </Text>
            </Pressable>
          </View>
          <ListGroup testID="leave-history">
            {history.slice(0, HISTORY_PREVIEW).map((request) => (
              <LeaveListRow key={request.id} request={request} onPress={onOpen} />
            ))}
          </ListGroup>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sectionRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
