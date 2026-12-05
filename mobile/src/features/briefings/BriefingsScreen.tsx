import { useRouter } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { EmptyState, ListGroup, Screen, ScreenHeader, Skeleton } from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { useMyBriefings } from './api';
import { BriefingRow } from './components/BriefingRow';
import { confirmedBriefings, pendingBriefings } from './presentation';

/** Profile › Safety briefings: the ones to confirm (most urgent first), then the confirmed ones. */
export function BriefingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation('briefings');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const timeZone = useMyProfile().data?.timeZone;
  const query = useMyBriefings();
  const refresh = usePullToRefresh(() => query.refetch());
  const open = (id: string) => router.push({ pathname: '/briefings/[id]', params: { id } });

  return (
    <Screen
      header={<ScreenHeader title={t('title')} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="briefings-screen"
    >
      <QueryView
        query={query}
        testID="briefings"
        loading={
          <View style={{ gap: theme.space[8] }}>
            <Skeleton height={20} width="40%" />
            <Skeleton height={96} radius={theme.radius.card} />
          </View>
        }
      >
        {(items) => {
          const pending = pendingBriefings(items);
          const confirmed = confirmedBriefings(items);
          if (pending.length === 0 && confirmed.length === 0) {
            return (
              <EmptyState
                icon={ShieldCheck}
                title={t('list.empty')}
                variant="card"
                testID="briefings-empty"
              />
            );
          }
          return (
            <>
              {pending.length > 0 ? (
                <ListGroup title={t('list.pending')} testID="briefings-pending">
                  {pending.map((briefing) => (
                    <BriefingRow
                      key={briefing.id}
                      briefing={briefing}
                      language={language}
                      timeZone={timeZone}
                      onPress={() => open(briefing.id)}
                    />
                  ))}
                </ListGroup>
              ) : null}
              {confirmed.length > 0 ? (
                <ListGroup title={t('list.confirmed')} testID="briefings-confirmed">
                  {confirmed.map((briefing) => (
                    <BriefingRow
                      key={briefing.id}
                      briefing={briefing}
                      language={language}
                      timeZone={timeZone}
                      onPress={() => open(briefing.id)}
                    />
                  ))}
                </ListGroup>
              ) : null}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
