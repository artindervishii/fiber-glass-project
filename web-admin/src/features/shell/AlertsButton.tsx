'use client';

import { Bell, BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { IconButton } from '@/components/button/IconButton';
import { EmptyState } from '@/components/feedback/States';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { cn } from '@/lib/cn';

/**
 * The bell and its notification center (Dashboard · Notification center). The panel lists the alerts of the
 * alerts endpoint once it is wired in; until then it shows the designed empty state and no count.
 */
export function AlertsButton({ onBrand = false }: { onBrand?: boolean }) {
  const t = useTranslations('shell');
  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton
          label={t('alerts.label')}
          icon={<Bell strokeWidth={1.75} />}
          size="shell"
          variant={onBrand ? 'onBrand' : 'ghost'}
          noTooltip
          className={cn(onBrand && 'text-text-on-brand')}
        />
      </PopoverTrigger>
      <PopoverContent
        align="center"
        label={t('alerts.title')}
        className="w-panel max-w-(--radix-popover-content-available-width)"
      >
        <div className="flex h-48 items-center border-b border-admin-border-default px-16">
          <h2 className="fga-heading-card text-text-primary">{t('alerts.title')}</h2>
        </div>
        <EmptyState icon={<BellOff strokeWidth={1.75} />} title={t('alerts.emptyTitle')}>
          {t('alerts.emptyBody')}
        </EmptyState>
      </PopoverContent>
    </Popover>
  );
}
