import { useRouter } from 'expo-router';
import { Award, Info } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { EmptyState, Icon, ListGroup, Screen, ScreenHeader, Skeleton, Text } from '@/components';
import { clearViewedFiles } from '@/features/briefings/protectedFile';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { useMyQualifications } from './api';
import { QualificationRow } from './components/QualificationRow';
import { QualificationSheet } from './components/QualificationSheet';
import { sortQualifications } from './presentation';
import type { QualificationResponse } from './types';

/**
 * Profile › Qualifications: the employee's records, read-only (the office keeps them). Expired first, then
 * expiring soon, then valid. `openId` (from a notification) opens that record's details.
 */
export function QualificationsScreen({ openId }: { openId?: string }) {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation('qualifications');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const query = useMyQualifications();
  const refresh = usePullToRefresh(() => query.refetch());
  const [selected, setSelected] = useState<QualificationResponse | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const items = useMemo(() => sortQualifications(query.data ?? []), [query.data]);

  // A notification about one record opens it once the list is there (state adjusted while rendering).
  const [handledOpenId, setHandledOpenId] = useState<string | undefined>(undefined);
  const openMatch = openId && handledOpenId !== openId ? items.find((item) => item.id === openId) : undefined;
  if (openId && openMatch) {
    setHandledOpenId(openId);
    setSelected(openMatch);
    setSheetOpen(true);
  }

  // Viewed certificates never outlive the screen.
  useEffect(() => () => clearViewedFiles(), []);

  return (
    <Screen
      header={<ScreenHeader title={t('title')} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="qualifications-screen"
    >
      <View style={[styles.note, { gap: theme.space[8] }]}>
        <Icon icon={Info} size={theme.size.iconSm} color={theme.colors.textSecondary} />
        <Text
          variant="bodySmall"
          color="textSecondary"
          style={styles.flex}
          testID="qualifications-office-note"
        >
          {t('officeNote')}
        </Text>
      </View>
      <QueryView
        query={query}
        testID="qualifications"
        loading={
          <View style={{ gap: theme.space[8] }}>
            <Skeleton height={96} radius={theme.radius.card} />
            <Skeleton height={96} radius={theme.radius.card} />
          </View>
        }
      >
        {() =>
          items.length === 0 ? (
            <EmptyState icon={Award} title={t('empty')} variant="card" testID="qualifications-empty" />
          ) : (
            <ListGroup testID="qualifications-list">
              {items.map((item) => (
                <QualificationRow
                  key={item.id}
                  item={item}
                  language={language}
                  onPress={() => {
                    setSelected(item);
                    setSheetOpen(true);
                  }}
                />
              ))}
            </ListGroup>
          )
        }
      </QueryView>
      <QualificationSheet
        item={selected}
        visible={sheetOpen}
        language={language}
        onClose={() => setSheetOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
});
