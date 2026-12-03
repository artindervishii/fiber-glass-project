'use client';

import { type QueryClient, QueryClientContext, useIsFetching } from '@tanstack/react-query';
import { RotateCw, WifiOff } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useContext, useSyncExternalStore } from 'react';
import { ApiError } from '@/lib/api/errors';
import { Button } from '../button/Button';
import { Banner } from './Banner';

/** When any query last brought data from the backend (0: not yet). */
function lastSuccessAt(client: QueryClient): number {
  let latest = 0;
  for (const query of client.getQueryCache().getAll()) latest = Math.max(latest, query.state.dataUpdatedAt);
  return latest;
}

/** When a query last failed because the backend could not be reached (0: none is failing). */
function lastUnreachableAt(client: QueryClient): number {
  let latest = 0;
  for (const query of client.getQueryCache().getAll()) {
    const { status, error, errorUpdatedAt } = query.state;
    if (status !== 'error') continue;
    const apiError = error instanceof ApiError ? error : ApiError.fromThrown(error);
    if (apiError.isUnreachable) latest = Math.max(latest, errorUpdatedAt);
  }
  return latest;
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

const never = () => 0;

/**
 * "Connection problem" (16 System States): the latest request to the backend failed to reach it, so figures on
 * the page may be older than they look. Names the last successful update and offers to load the page's data
 * again; it disappears as soon as any request gets through. While the browser is offline it says so instead.
 * The drawn "Status page" button is left out: there is no status page. Renders nothing outside a QueryClient.
 */
export function ConnectionBanner({ className }: { className?: string }) {
  const client = useContext(QueryClientContext);
  return client ? <ConnectionBannerFor client={client} className={className} /> : null;
}

function ConnectionBannerFor({ client, className }: { client: QueryClient; className?: string }) {
  const t = useTranslations('common');
  const format = useFormatter();
  const subscribe = useCallback(
    (onChange: () => void) => client.getQueryCache().subscribe(onChange),
    [client],
  );
  const succeededAt = useSyncExternalStore(subscribe, () => lastSuccessAt(client), never);
  const failedAt = useSyncExternalStore(subscribe, () => lastUnreachableAt(client), never);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const fetching = useIsFetching({ type: 'active' }, client) > 0;

  if (!online) {
    return (
      <Banner tone="danger" icon={WifiOff} title={t('states.offlineTitle')} className={className}>
        {t('states.offlineBody')}
      </Banner>
    );
  }
  if (failedAt <= succeededAt) return null;

  const updated = new Date(succeededAt);
  const sameDay = updated.toDateString() === new Date().toDateString();
  return (
    <Banner
      tone="danger"
      title={t('states.connectionTitle')}
      className={className}
      actions={
        <Button
          size="small"
          icon={<RotateCw strokeWidth={1.75} />}
          loading={fetching}
          onClick={() => void client.refetchQueries({ type: 'active' })}
        >
          {t('actions.retry')}
        </Button>
      }
    >
      {succeededAt > 0
        ? t('states.connectionBody', {
            time: format.dateTime(
              updated,
              sameDay ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' },
            ),
          })
        : t('states.connectionBodyNoUpdate')}
    </Banner>
  );
}
