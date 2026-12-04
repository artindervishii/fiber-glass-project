'use client';

import { useFormatter, useNow, useTimeZone, useTranslations } from 'next-intl';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { todayIn } from '@/components/date/dates';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { Badge, StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { useErrorMessage } from '@/lib/api/messages';
import { useProfile } from '@/lib/auth/AccessProvider';
import { type SignInSession, useMySessions, useSignOutOtherSessions, useSignOutSession } from './api';

/** "Today 10:55", "Yesterday 18:42", otherwise "Thu, 12 Nov, 09:15", in the reader's time zone. */
function useLastActive() {
  const t = useTranslations('settings.security.sessions');
  const format = useFormatter();
  const timeZone = useTimeZone() ?? 'UTC';
  const now = useNow({ updateInterval: 60_000 });
  return (instant: string) => {
    const at = new Date(instant);
    const time = format.dateTime(at, { hour: '2-digit', minute: '2-digit' });
    const day = todayIn(timeZone, at);
    const today = todayIn(timeZone, now);
    if (day === today) return t('today', { time });
    if (day === todayIn(timeZone, new Date(now.getTime() - 86_400_000))) return t('yesterday', { time });
    return format.dateTime(at, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  };
}

/**
 * Settings · Security and account: the signed-in account's own sessions on this platform and the mobile app,
 * with sign-out per session or for all others. No locations are recorded for sessions.
 */
export function SessionsCard() {
  const t = useTranslations('settings.security.sessions');
  const profile = useProfile();
  const sessions = useMySessions();
  const signOutOthers = useSignOutOtherSessions();
  const errorMessage = useErrorMessage();
  const others = sessions.data?.filter((session) => !session.current).length ?? 0;

  return (
    <Card
      title={profile ? t('titleFor', { name: profile.displayName }) : t('title')}
      flush
      actions={
        <Button
          variant="destructive"
          size="small"
          disabled={others === 0}
          loading={signOutOthers.isPending}
          onClick={() =>
            signOutOthers.mutate(undefined, {
              onSuccess: () => notify.success(t('othersSignedOut')),
              onError: (error) => notify.error(t('failed', { reason: errorMessage(error) })),
            })
          }
        >
          {t('signOutOthers')}
        </Button>
      }
    >
      {sessions.isPending ? (
        <div className="flex flex-col gap-12 p-16" aria-busy>
          <Skeleton className="h-16 w-1/2" />
          <Skeleton className="h-16 w-1/3" />
        </div>
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} title={t('loadFailed')} />
      ) : (
        <SessionTable sessions={sessions.data} />
      )}
    </Card>
  );
}

function SessionTable({ sessions }: { sessions: SignInSession[] }) {
  const t = useTranslations('settings.security.sessions');
  const format = useFormatter();
  const lastActive = useLastActive();
  const signOut = useSignOutSession();
  const errorMessage = useErrorMessage();
  const ordered = [...sessions].sort(
    (a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt),
  );

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse">
        <thead className="bg-admin-surface-subtle">
          <tr className="h-36 border-b border-admin-border-default">
            <th scope="col" className="pr-12 pl-16 text-left fga-label text-admin-text-tertiary">
              {t('device')}
            </th>
            <th
              scope="col"
              className="px-12 text-left fga-label whitespace-nowrap text-admin-text-tertiary max-tablet:hidden"
            >
              {t('lastActive')}
            </th>
            <th scope="col" className="pr-16 pl-12">
              <span className="sr-only">{t('actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((session) => {
            const active = session.current ? (
              <StatusMark tone="success">{t('activeNow')}</StatusMark>
            ) : (
              lastActive(session.lastActiveAt)
            );
            return (
              <tr key={session.id} className="border-b border-admin-border-default last:border-b-0">
                <td className="py-6 pr-12 pl-16">
                  <span className="block fga-body-default text-text-primary">
                    {session.deviceName ?? t(`client.${session.clientType}`)}
                  </span>
                  <span className="block fga-caption text-admin-text-tertiary">
                    {session.current
                      ? t('thisDevice')
                      : t('signedIn', {
                          date: format.dateTime(new Date(session.signedInAt), {
                            day: 'numeric',
                            month: 'short',
                          }),
                        })}
                  </span>
                  {/* On a phone the last-active column folds into the device cell. */}
                  <span className="block fga-caption text-admin-text-secondary tablet:hidden">{active}</span>
                </td>
                <td className="px-12 py-6 fga-body-default whitespace-nowrap text-text-primary max-tablet:hidden">
                  {active}
                </td>
                <td className="py-6 pr-16 pl-12 text-right">
                  {session.current ? (
                    <Badge tone="neutral">{t('current')}</Badge>
                  ) : (
                    <Button
                      size="small"
                      loading={signOut.isPending && signOut.variables === session.id}
                      disabled={signOut.isPending}
                      aria-label={t('signOutNamed', {
                        device: session.deviceName ?? t(`client.${session.clientType}`),
                      })}
                      onClick={() =>
                        signOut.mutate(session.id, {
                          onSuccess: () => notify.success(t('signedOut')),
                          onError: (error) => notify.error(t('failed', { reason: errorMessage(error) })),
                        })
                      }
                    >
                      {t('signOut')}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
