import { useRouter } from 'expo-router';
import { CalendarDays, MapPin, Megaphone } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, Card, Icon, IconTile, Screen, ScreenHeader, Skeleton, Text } from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { formatDateTime } from '@/features/hours/datetime';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { formatTime, formatWeekdayDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useAnnouncement } from './api';
import type { Announcement } from './types';

/** Company news detail (notifications/company-news). */
export function CompanyNewsScreen({ id }: { id: string }) {
  const { t } = useTranslation('notifications');
  const router = useRouter();
  const theme = useTheme();
  const announcement = useAnnouncement(id);
  return (
    <Screen
      header={<ScreenHeader title={t('news.title')} onBack={() => router.back()} />}
      footer={<AppButton label={t('news.gotIt')} onPress={() => router.back()} testID="news-got-it" />}
      testID="company-news"
    >
      <QueryView
        query={announcement}
        testID="company-news"
        loading={
          <View style={{ gap: theme.space[16] }}>
            <Skeleton height={48} />
            <Skeleton height={34} width="80%" />
            <Skeleton height={120} />
          </View>
        }
      >
        {(data) => <News announcement={data} />}
      </QueryView>
    </Screen>
  );
}

function News({ announcement }: { announcement: Announcement }) {
  const { t, i18n } = useTranslation('notifications');
  const theme = useTheme();
  const profile = useMyProfile().data;
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const timeZone = profile?.timeZone;
  const audience =
    announcement.audience === 'ALL'
      ? t('news.allCrews')
      : announcement.teams.map((team) => team.name).join(', ');
  const start = announcement.eventStartsAt;
  const end = announcement.eventEndsAt;
  const author = [announcement.publishedByName, announcement.publishedByJobTitle].filter(Boolean).join(' · ');

  return (
    <>
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <IconTile icon={Megaphone} background="accentSubtle" color="textAccent" size={48} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{profile?.company.name ?? t('news.company')}</Text>
          <Text variant="labelCaption" color="textTertiary">
            {`${formatDateTime(announcement.publishedAt, { timeZone, language })} · ${audience}`}
          </Text>
        </View>
      </View>
      <Text variant="headingH1" accessibilityRole="header">
        {announcement.title}
      </Text>
      <Text variant="bodyDefault" color="textSecondary">
        {announcement.body}
      </Text>
      {start || announcement.locationName ? (
        <Card testID="news-event">
          <View style={{ gap: theme.space[12] }}>
            {start ? (
              <View style={[styles.row, styles.top, { gap: theme.space[12] }]}>
                <Icon icon={CalendarDays} size={theme.size.icon} color={theme.colors.textAccent} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{formatWeekdayDate(new Date(start), language)}</Text>
                  <Text variant="labelCaption" color="textTertiary">
                    {end
                      ? `${formatTime(start, timeZone)} – ${formatTime(end, timeZone)}`
                      : formatTime(start, timeZone)}
                  </Text>
                </View>
              </View>
            ) : null}
            {start && announcement.locationName ? (
              <View style={[styles.divider, { backgroundColor: theme.colors.borderDefault }]} />
            ) : null}
            {announcement.locationName ? (
              <View style={[styles.row, styles.top, { gap: theme.space[12] }]}>
                <Icon icon={MapPin} size={theme.size.icon} color={theme.colors.textAccent} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{announcement.locationName}</Text>
                  {announcement.locationAddress ? (
                    <Text variant="labelCaption" color="textTertiary">
                      {announcement.locationAddress}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}
      {author ? (
        <Text variant="labelCaption" color="textSecondary">
          {author}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { alignItems: 'flex-start' },
  flex: { flex: 1 },
  divider: { height: 1 },
});
