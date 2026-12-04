'use client';

import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Toaster as Sonner, toast } from 'sonner';

/**
 * Toasts: a raised surface with a border and the floating shadow, a 16 px status icon, one short line and an
 * optional action ("Undo", "Retry", "Download"). Success confirms an action; failures offer Retry. Banners, not
 * toasts, are for conditions that stay until their cause is gone.
 */
export function Toaster() {
  const t = useTranslations('common');
  return (
    <Sonner
      position="bottom-center"
      visibleToasts={3}
      duration={6000}
      closeButton={false}
      containerAriaLabel={t('toastRegion')}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full min-w-0 items-center gap-12 rounded-menu border border-admin-border-default bg-surface-raised py-12 pr-12 pl-16 text-text-primary shadow-overlay fga-body-strong',
          title: 'min-w-0 flex-1',
          icon: 'flex shrink-0 items-center [&_svg]:size-16',
          actionButton:
            'inline-flex h-control-small shrink-0 items-center rounded-control border border-admin-border-strong bg-surface-default px-8 fga-label text-text-primary outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring',
        },
      }}
      icons={{
        success: <CircleCheck aria-hidden className="text-status-success-text" strokeWidth={2} />,
        error: <CircleAlert aria-hidden className="text-status-danger-text" strokeWidth={2} />,
        info: <Info aria-hidden className="text-admin-text-tertiary" strokeWidth={2} />,
      }}
    />
  );
}

export interface NotifyAction {
  label: string;
  onClick: () => void;
}

/** Show a toast. Keep the text short and say what happened ("Changes saved", "8 timesheets approved"). */
export const notify = {
  success(message: string, action?: NotifyAction) {
    return toast.success(message, action ? { action } : undefined);
  },
  error(message: string, retry?: NotifyAction) {
    return toast.error(message, retry ? { action: retry, duration: 10000 } : { duration: 10000 });
  },
  info(message: string, action?: NotifyAction) {
    return toast.info(message, action ? { action } : undefined);
  },
  dismiss(id?: string | number) {
    toast.dismiss(id);
  },
};
