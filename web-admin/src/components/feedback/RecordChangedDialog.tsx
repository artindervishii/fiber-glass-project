'use client';

import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Button } from '../button/Button';
import { Dialog } from '../overlay/Dialog';

export interface RecordChangedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Loads the record again; the dialog closes when it is done. */
  onReload: () => void;
  reloading?: boolean;
  /** "This request was already decided"; defaults to "This record was changed elsewhere". */
  title?: ReactNode;
  /** Replaces the default explanation that nothing was saved. */
  description?: ReactNode;
  /** Details of what changed (who decided it, the current status), shown under the explanation. */
  children?: ReactNode;
  /** "Reload request"; defaults to "Reload". */
  reloadLabel?: string;
}

/**
 * Record changed elsewhere (16 System States): someone saved the record after this page loaded it, so the
 * backend refused the change with 409 CONFLICT. Nothing was saved; the user reloads to see the current state.
 */
export function RecordChangedDialog({
  open,
  onOpenChange,
  onReload,
  reloading = false,
  title,
  description,
  children,
  reloadLabel,
}: RecordChangedDialogProps) {
  const t = useTranslations('common');
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      tone="warning"
      icon={<RefreshCw strokeWidth={1.75} />}
      title={title ?? t('recordChanged.title')}
      subtitle={t('recordChanged.subtitle')}
      busy={reloading}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={reloading}>
            {t('actions.close')}
          </Button>
          <Button
            variant="primary"
            icon={<RefreshCw strokeWidth={1.75} />}
            onClick={onReload}
            loading={reloading}
          >
            {reloadLabel ?? t('recordChanged.reload')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-12">
        <p>{description ?? t('recordChanged.body')}</p>
        {children}
      </div>
    </Dialog>
  );
}
