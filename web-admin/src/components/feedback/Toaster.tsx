'use client';

import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Toaster as Sonner, toast } from 'sonner';

/**
 * Toasts as drawn on the Toasts and banners board: a dark navy pill with white text and an optional cyan
 * action ("Undo", "Retry", "Download"). Success confirms an action; failures offer Retry. Banners, not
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
            'flex w-full min-w-0 items-center gap-10 rounded-card bg-brand-navy py-12 pr-16 pl-12 text-text-on-brand shadow-overlay fga-body-default font-medium',
          title: 'min-w-0 flex-1',
          icon: 'flex shrink-0 items-center [&_svg]:size-18',
          actionButton:
            'shrink-0 rounded-control px-4 fga-body-strong text-brand-fiber-cyan outline-none hover:underline focus-visible:shadow-focus-ring',
        },
      }}
      icons={{
        success: <CircleCheck aria-hidden className="text-status-live-dot" strokeWidth={1.75} />,
        error: <CircleAlert aria-hidden className="text-status-danger-subtle" strokeWidth={1.75} />,
        info: <Info aria-hidden className="text-brand-fiber-cyan" strokeWidth={1.75} />,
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
