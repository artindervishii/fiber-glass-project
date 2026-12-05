import { useRouter } from 'expo-router';
import { ClipboardList, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppButton, EmptyState, ListGroup, Screen, ScreenHeader, Skeleton } from '@/components';
import { zonedIsoDate } from '@/features/hours/datetime';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { useSiteReports } from './api';
import { NewReportSheet } from './components/NewReportSheet';
import { SiteReportRow } from './components/SiteReportRow';

/** Profile › Daily site reports: recent reports on the supervisor's job sites, and "New report". */
export function SiteReportsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation('siteReports');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const timeZone = useMyProfile().data?.timeZone;
  const query = useSiteReports();
  const refresh = usePullToRefresh(() => query.refetch());
  const [creating, setCreating] = useState(false);
  // A fresh sheet for each "New report" (today and the assigned site preselected again).
  const [sheetKey, setSheetKey] = useState(0);
  const startNew = () => {
    setSheetKey((key) => key + 1);
    setCreating(true);
  };
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const today = zonedIsoDate(new Date(), timeZone);
  const open = (id: string) => router.push({ pathname: '/site-reports/[id]', params: { id } });

  return (
    <Screen
      header={<ScreenHeader title={t('title')} onBack={() => router.back()} />}
      refreshControl={refresh}
      footer={<AppButton label={t('list.new')} icon={Plus} onPress={startNew} testID="site-reports-new" />}
      footerMode="pinned"
      testID="site-reports-screen"
    >
      <QueryView
        query={query}
        testID="site-reports"
        loading={
          <View style={{ gap: theme.space[8] }}>
            <Skeleton height={20} width="40%" />
            <Skeleton height={120} radius={theme.radius.card} />
          </View>
        }
      >
        {() =>
          items.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={t('list.empty')}
              variant="card"
              testID="site-reports-empty"
            />
          ) : (
            <>
              <ListGroup testID="site-reports-list">
                {items.map((report) => (
                  <SiteReportRow
                    key={report.id}
                    report={report}
                    today={today}
                    language={language}
                    onPress={() => open(report.id)}
                  />
                ))}
              </ListGroup>
              {query.hasNextPage ? (
                <AppButton
                  label={t('list.more')}
                  variant="ghost"
                  onPress={() => query.fetchNextPage()}
                  loading={query.isFetchingNextPage}
                  testID="site-reports-more"
                />
              ) : null}
            </>
          )
        }
      </QueryView>
      <NewReportSheet
        key={sheetKey}
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(report) => {
          setCreating(false);
          open(report.id);
        }}
        timeZone={timeZone}
        language={language}
      />
    </Screen>
  );
}
