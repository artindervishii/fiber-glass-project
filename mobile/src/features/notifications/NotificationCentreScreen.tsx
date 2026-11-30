import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, View } from 'react-native';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  EmptyState,
  haptics,
  ListGroup,
  NotificationRow,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  Text,
} from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { useMarkAllRead, useMarkRead, useMarkUnread, useNotifications } from './api';
import { groupNotifications, notificationContent, timeLabel, type NotificationGroup } from './presentation';
import { PushSoftPrompt } from './PushSoftPrompt';
import { routeForTarget } from './targets';
import type { AppNotification } from './types';

/** Notification centre (notifications/unread, empty, marked-as-read). */
export function NotificationCentreScreen() {
  const { t } = useTranslation('notifications');
  const theme = useTheme();
  const router = useRouter();
  const message = useErrorMessage();
  const notifications = useNotifications();
  const markAllRead = useMarkAllRead();
  const markUnread = useMarkUnread();
  const items = notifications.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadIds = items.filter((n) => !n.readAt).map((n) => n.id);

  const readAll = () => {
    if (unreadIds.length === 0) return;
    const ids = unreadIds;
    haptics.success();
    markAllRead.mutate(undefined, {
      onSuccess: () =>
        showToast({
          tone: 'success',
          position: 'bottom',
          message: t('markedRead', { count: ids.length }),
          action: { label: t('undo'), onPress: () => markUnread.mutate(ids) },
        }),
      onError: (error) => showToast({ tone: 'error', message: message(error) }),
    });
  };

  return (
    <Screen
      header={
        <ScreenHeader
          title={t('title')}
          onBack={() => router.back()}
          action={
            items.length > 0 ? (
              <Pressable
                onPress={readAll}
                disabled={unreadIds.length === 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: unreadIds.length === 0 }}
                hitSlop={theme.space[8]}
                style={{
                  paddingHorizontal: theme.space[12],
                  minHeight: theme.size.touchMinimum,
                  justifyContent: 'center',
                }}
                testID="notifications-read-all"
              >
                <Text variant="labelField" color={unreadIds.length === 0 ? 'textDisabled' : 'textAccent'}>
                  {t('markAllRead')}
                </Text>
              </Pressable>
            ) : undefined
          }
        />
      }
      refreshControl={
        <RefreshControl
          refreshing={notifications.isRefetching && !notifications.isFetchingNextPage}
          onRefresh={() => void notifications.refetch()}
          tintColor={theme.colors.accentDefault}
          colors={[theme.colors.accentDefault]}
        />
      }
      testID="notifications-screen"
    >
      <QueryView
        query={notifications}
        testID="notifications"
        loading={
          <View style={{ gap: theme.space[12] }}>
            <Skeleton height={240} radius={theme.radius.card} />
            <Skeleton height={160} radius={theme.radius.card} />
          </View>
        }
      >
        {() =>
          items.length === 0 ? (
            <View style={{ flex: 1, justifyContent: 'center', gap: theme.space[24] }}>
              <PushSoftPrompt context="centre" />
              <EmptyState
                icon={Bell}
                title={t('emptyTitle')}
                body={t('emptyBody')}
                action={{ label: t('settings'), onPress: () => router.push('/profile/notifications') }}
                testID="notifications-empty"
              />
            </View>
          ) : (
            <>
              <NotificationGroups items={items} />
              {notifications.hasNextPage ? (
                <AppButton
                  label={t('more')}
                  variant="secondary"
                  loading={notifications.isFetchingNextPage}
                  onPress={() => notifications.fetchNextPage()}
                  testID="notifications-more"
                />
              ) : null}
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}

function NotificationGroups({ items }: { items: readonly AppNotification[] }) {
  const { t, i18n } = useTranslation('notifications');
  const theme = useTheme();
  const router = useRouter();
  const markRead = useMarkRead();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;

  const titleFor = (group: NotificationGroup, fresh: number) =>
    group === 'today' && fresh > 0 ? t('group.todayNew', { count: fresh }) : t(`group.${group}`);

  const open = (notification: AppNotification) => {
    if (!notification.readAt) markRead.mutate(notification.id);
    router.push(routeForTarget(notification.target));
  };

  return (
    <View style={{ gap: theme.space[20] }}>
      {groupNotifications(items).map(({ group, items: groupItems }) => (
        <ListGroup
          key={group}
          title={titleFor(group, groupItems.filter((n) => !n.readAt).length)}
          testID={`notifications-${group}`}
        >
          {groupItems.map((notification) => {
            const content = notificationContent(notification, language);
            return (
              <NotificationRow
                key={notification.id}
                icon={content.icon}
                iconColor={content.iconColor}
                title={content.title}
                body={content.body}
                time={timeLabel(notification.createdAt, group, language)}
                unread={!notification.readAt}
                unreadLabel={t('unread')}
                onPress={() => open(notification)}
                testID={`notification-${notification.id}`}
              />
            );
          })}
        </ListGroup>
      ))}
    </View>
  );
}
