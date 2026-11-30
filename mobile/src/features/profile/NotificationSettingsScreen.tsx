import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ListGroup, Screen, ScreenHeader, showToast, Skeleton, Text, Toggle } from '@/components';
import { useTheme } from '@/theme';

import { useMyProfile, useUpdatePreferences } from './api';
import type { NotificationPreferences, NotificationTopic } from './types';

const TOPICS: { key: NotificationTopic; caption: `${NotificationTopic}Caption` }[] = [
  { key: 'leaveUpdates', caption: 'leaveUpdatesCaption' },
  { key: 'correctionUpdates', caption: 'correctionUpdatesCaption' },
  { key: 'clockOutReminders', caption: 'clockOutRemindersCaption' },
  { key: 'companyNews', caption: 'companyNewsCaption' },
  { key: 'syncProblems', caption: 'syncProblemsCaption' },
];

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
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('profile');
  const { data: profile } = useMyProfile();
  const update = useUpdatePreferences();
  const preferences = profile?.notificationPreferences;

  const save = (next: NotificationPreferences) => {
    update.mutate(
      { notificationPreferences: next },
      { onError: () => showToast({ message: t('notifications.saveFailed'), tone: 'error' }) },
    );
  };

  return (
    <Screen header={<ScreenHeader title={t('notifications.title')} onBack={() => router.back()} />}>
      {preferences ? (
        <>
          <ListGroup title={t('notifications.tellMeAbout')}>
            {TOPICS.map((topic) => (
              <ToggleRow
                key={topic.key}
                title={t(`notifications.${topic.key}`)}
                caption={t(`notifications.${topic.caption}`)}
                value={preferences[topic.key]}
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
      ) : (
        <View style={{ gap: theme.space[12] }}>
          <Skeleton height={18} width="40%" />
          <Skeleton height={320} radius={theme.radius.card} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1 },
});
