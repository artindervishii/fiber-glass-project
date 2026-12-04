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
  StatusChip,
  Text,
} from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { useMarkAllRead, useMarkRead, useMarkUnread, useNotifications, usePinnedNotifications } from './api';
import {
  groupNotifications,
  groupOf,
  notificationContent,
  priorityChip,
  splitPinned,
  timeLabel,
  type NotificationGroup,
} from './presentation';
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
  const pinnedList = usePinnedNotifications();
  const markAllRead = useMarkAllRead();
  const markUnread = useMarkUnread();
  const { pinned, rest } = splitPinned(
    notifications.data?.pages.flatMap((page) => page.items) ?? [],
    pinnedList.data?.items ?? [],
  );
  const items = [...pinned, ...rest];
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
                <Text variant="labelField" color={unreadIds.length === 0 ? 'textDisabled' : 'textPrimary'}>
                  {t('markAllRead')}
                </Text>
              </Pressable>
            ) : undefined
          }
        />
      }
      refreshControl={
        <RefreshControl
          refreshing={
            (notifications.isRefetching && !notifications.isFetchingNextPage) || pinnedList.isRefetching
          }
          onRefresh={() => {
            void notifications.refetch();
            void pinnedList.refetch();
          }}
          tintColor={theme.colors.textSecondary}
          colors={[theme.colors.textPrimary]}
          progressBackgroundColor={theme.colors.surfaceRaised}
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
              <NotificationGroups pinned={pinned} rest={rest} />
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

function NotificationGroups({
  pinned,
  rest,
}: {
  pinned: readonly AppNotification[];
  rest: readonly AppNotification[];
}) {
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

  const row = (notification: AppNotification, group: NotificationGroup) => {
    const content = notificationContent(notification, language);
    const chip = priorityChip(notification.priority, language);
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
        chip={
          chip ? (
            <StatusChip
              label={chip.label}
              tone={chip.tone}
              icon={chip.icon}
              testID={`notification-${notification.id}-priority`}
            />
          ) : undefined
        }
        testID={`notification-${notification.id}`}
      />
    );
  };

  return (
    <View style={{ gap: theme.space[20] }}>
      {pinned.length > 0 ? (
        <ListGroup title={t('group.pinned')} testID="notifications-pinned">
          {pinned.map((notification) => row(notification, groupOf(notification.createdAt)))}
        </ListGroup>
      ) : null}
      {groupNotifications(rest).map(({ group, items: groupItems }) => (
        <ListGroup
          key={group}
          title={titleFor(group, groupItems.filter((n) => !n.readAt).length)}
          testID={`notifications-${group}`}
        >
          {groupItems.map((notification) => row(notification, group))}
        </ListGroup>
      ))}
    </View>
  );
}
