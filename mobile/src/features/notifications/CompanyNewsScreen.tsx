import { useRouter } from 'expo-router';
import { CalendarDays, MapPin, Megaphone } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isApiError, useErrorMessage } from '@/api';
import {
  AppButton,
  Card,
  Icon,
  IconTile,
  InlineBanner,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
} from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { formatDateTime } from '@/features/hours/datetime';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { formatTime, formatWeekdayDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useAnnouncement, useConfirmAnnouncement } from './api';
import { confirmedCaption, priorityChip } from './presentation';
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
      footer={<NewsFooter id={id} announcement={announcement.data} onDone={() => router.back()} />}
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
      : announcement.audience === 'TEAMS' && announcement.teams.length > 0
        ? announcement.teams.map((team) => team.name).join(', ')
        : t('news.sentToYou');
  const chip = priorityChip(announcement.priority, language);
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
      {chip ? (
        <StatusChip label={chip.label} tone={chip.tone} icon={chip.icon} testID="news-priority" />
      ) : null}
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

/**
 * "Confirm I've read it" while the office waits for a confirmation, then when it was confirmed. There is
 * no outbox for this: offline, the press fails at once and says that a connection is needed.
 */
function NewsFooter({
  id,
  announcement,
  onDone,
}: {
  id: string;
  announcement: Announcement | undefined;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation('notifications');
  const message = useErrorMessage();
  const confirm = useConfirmAnnouncement(id);
  const timeZone = useMyProfile().data?.timeZone;
  const language = isLanguage(i18n.language) ? i18n.language : undefined;

  if (announcement?.confirmationRequested && !announcement.confirmedAt) {
    const error = confirm.error;
    const offline = isApiError(error) && error.kind === 'network';
    return (
      <>
        {error ? (
          <InlineBanner
            tone={offline ? 'offline' : 'danger'}
            title={offline ? t('news.confirmOffline') : message(error)}
            testID="news-confirm-error"
          />
        ) : (
          <Text variant="bodySmall" color="textSecondary">
            {t('news.confirmPrompt')}
          </Text>
        )}
        <AppButton
          label={t('news.confirm')}
          loading={confirm.isPending}
          onPress={() => confirm.mutate()}
          testID="news-confirm"
        />
      </>
    );
  }
  return (
    <>
      {announcement?.confirmedAt ? (
        <Text variant="bodySmall" color="textSecondary" testID="news-confirmed">
          {confirmedCaption(announcement.confirmedAt, { timeZone, language })}
        </Text>
      ) : null}
      <AppButton label={t('news.gotIt')} onPress={onDone} testID="news-got-it" />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { alignItems: 'flex-start' },
  flex: { flex: 1 },
  divider: { height: 1 },
});
