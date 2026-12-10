import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  ListGroup,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  SkeletonGroup,
  SkeletonListGroup,
  SkeletonRow,
  SkeletonText,
  Text,
  Toggle,
} from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { useTheme } from '@/theme';

import { useMyProfile, useUpdatePreferences } from './api';
import type { NotificationPreferences, NotificationTopic } from './types';

const TOPICS: { key: NotificationTopic; caption: `${NotificationTopic}Caption` }[] = [
  { key: 'leaveUpdates', caption: 'leaveUpdatesCaption' },
  { key: 'correctionUpdates', caption: 'correctionUpdatesCaption' },
  { key: 'workReminders', caption: 'workRemindersCaption' },
  { key: 'clockOutReminders', caption: 'clockOutRemindersCaption' },
  { key: 'companyNews', caption: 'companyNewsCaption' },
  { key: 'syncProblems', caption: 'syncProblemsCaption' },
];

/** The Toggle's track. */
const TOGGLE_WIDTH = 48;
const TOGGLE_HEIGHT = 28;

interface ToggleRowProps {
  title: string;
  caption: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/** Title, caption and a switch (design/screens/profile/notification-preferences). */
function ToggleRow({ title, caption, value, onChange, disabled, testID }: ToggleRowProps) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[12] }]}>
      <View style={styles.texts}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="labelCaption" color="textTertiary">
          {caption}
        </Text>
      </View>
      <Toggle
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        testID={testID}
      />
    </View>
  );
}

/** Profile › Notifications: topics and quiet hours, saved with `PUT /me/preferences`. */
export function NotificationSettingsScreen() {
  const router = useRouter();
  const { t } = useTranslation('profile');
  const profile = useMyProfile();
  const update = useUpdatePreferences();

  const save = (next: NotificationPreferences) => {
    update.mutate(
      { notificationPreferences: next },
      { onError: () => showToast({ message: t('notifications.saveFailed'), tone: 'error' }) },
    );
  };

  return (
    <Screen header={<ScreenHeader title={t('notifications.title')} onBack={() => router.back()} />}>
      <QueryView query={profile} loading={<PreferencesSkeleton />} testID="notification-settings">
        {({ notificationPreferences: preferences }) => (
          <>
            <ListGroup title={t('notifications.tellMeAbout')}>
              {TOPICS.map((topic) => (
                <ToggleRow
                  key={topic.key}
                  title={t(`notifications.${topic.key}`)}
                  caption={t(`notifications.${topic.caption}`)}
                  value={preferences[topic.key] ?? true}
                  onChange={(value) => save({ ...preferences, [topic.key]: value })}
                  testID={`notify-${topic.key}`}
                />
              ))}
            </ListGroup>
            <ListGroup title={t('notifications.quietHours')}>
              <ToggleRow
                title={t('notifications.quietHoursLabel', {
                  start: preferences.quietHours.start,
                  end: preferences.quietHours.end,
                })}
                caption={t('notifications.quietHoursCaption')}
                value={preferences.quietHours.enabled}
                onChange={(enabled) =>
                  save({ ...preferences, quietHours: { ...preferences.quietHours, enabled } })
                }
                testID="notify-quietHours"
              />
            </ListGroup>
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** A ToggleRow's place: title and caption, the switch on the right. */
function ToggleRowSkeleton({ titleWidth }: { titleWidth: `${number}%` }) {
  const theme = useTheme();
  return (
    <SkeletonRow
      minHeight={0}
      trailing={<Skeleton width={TOGGLE_WIDTH} height={TOGGLE_HEIGHT} radius={theme.radius.full} />}
    >
      <SkeletonText variant="bodyStrong" width={titleWidth} />
      <SkeletonText variant="labelCaption" width="80%" />
    </SkeletonRow>
  );
}

const TOPIC_WIDTHS: `${number}%`[] = ['45%', '55%', '50%', '50%', '40%', '45%'];

function PreferencesSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup gap={theme.space[16]} testID="notification-settings-loading">
      <SkeletonListGroup title titleWidth="40%">
        {TOPIC_WIDTHS.map((width, index) => (
          <ToggleRowSkeleton key={index} titleWidth={width} />
        ))}
      </SkeletonListGroup>
      <SkeletonListGroup title titleWidth="30%">
        <ToggleRowSkeleton titleWidth="50%" />
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1 },
});
