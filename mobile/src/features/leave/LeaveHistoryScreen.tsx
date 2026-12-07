import { useRouter } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { AppButton, EmptyState, ListGroup, Screen, ScreenHeader } from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';

import { useLeaveHistory } from './api';
import { LeaveListRow } from './components/LeaveListRow';
import { LeaveHistorySkeleton } from './components/LeaveSkeletons';

/** Every leave request, newest first ("See all" on the overview). */
export function LeaveHistoryScreen() {
  const { t } = useTranslation('leave');
  const router = useRouter();
  const history = useLeaveHistory();
  const open = (id: string) => router.push({ pathname: '/leave/[id]', params: { id } });
  return (
    <Screen
      header={<ScreenHeader title={t('history.title')} onBack={() => router.back()} />}
      testID="leave-history-screen"
    >
      <QueryView query={history} loading={<LeaveHistorySkeleton />} testID="leave-history">
        {(data) => {
          const items = data.pages.flatMap((page) => page.items);
          if (items.length === 0) {
            return (
              <EmptyState
                variant="card"
                icon={CalendarDays}
                title={t('overview.emptyTitle')}
                body={t('overview.emptyBody')}
              />
            );
          }
          return (
            <>
              <ListGroup>
                {items.map((request) => (
                  <LeaveListRow key={request.id} request={request} onPress={open} />
                ))}
              </ListGroup>
              {history.hasNextPage ? (
                <AppButton
                  label={t('history.more')}
                  variant="secondary"
                  loading={history.isFetchingNextPage}
                  onPress={() => history.fetchNextPage()}
                  testID="leave-history-more"
                />
              ) : null}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
