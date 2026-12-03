'use client';

import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { IconButton } from '@/components/button/IconButton';
import { Counter } from '@/components/data/Counter';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { NotificationCenter } from '@/features/alerts/NotificationCenter';
import { useUnreadAlertCount } from '@/features/alerts/api';
import { useAccess } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';

/** The bell with its unread count and the notification center (Dashboard · Notification center). */
export function AlertsButton({ onBrand = false }: { onBrand?: boolean }) {
  const t = useTranslations('alerts');
  const access = useAccess();
  const [open, setOpen] = useState(false);
  const { data: unread } = useUnreadAlertCount(access.canUseDashboard);
  const label = unread ? t('labelUnread', { count: unread }) : t('label');

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span className="relative inline-flex">
        <PopoverTrigger asChild>
          <IconButton
            label={label}
            icon={<Bell strokeWidth={1.75} />}
            size="shell"
            variant={onBrand ? 'onBrand' : 'ghost'}
            noTooltip
            className={cn(onBrand && 'text-text-on-brand')}
          />
        </PopoverTrigger>
        {unread ? (
          <span aria-hidden className="pointer-events-none absolute -top-4 -right-6">
            <Counter value={unread} />
          </span>
        ) : null}
      </span>
      <PopoverContent
        align="center"
        label={t('center.title')}
        className="w-panel max-w-(--radix-popover-content-available-width) overflow-hidden"
      >
        {open ? <NotificationCenter unread={unread} onNavigate={() => setOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}
