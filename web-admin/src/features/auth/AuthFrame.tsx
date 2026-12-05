import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { LogoMark, Wordmark } from '@/components/brand/Logo';
import { LanguageMenu } from '@/features/shell/PreferenceControls';

const POINTS = ['attendance', 'approvals', 'leave'] as const;

/**
 * Frame of every sign-in page: a quiet navy panel with the logo and what the dashboard is for on the left from
 * 1024 px, the language button top right, the card centred on the neutral background, the copyright line at the
 * bottom. Below 1024 px the panel gives way to the logo in the top row.
 */
export function AuthFrame({ year, children }: { year: number; children: ReactNode }) {
  const t = useTranslations('auth');
  const common = useTranslations('common');
  return (
    <div className="flex min-h-dvh bg-background-app">
      <BrandPanel />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-16 px-16 py-16 tablet:px-40 tablet:py-20">
          <span className="mr-auto flex items-center gap-8 text-text-primary laptop:hidden">
            <LogoMark className="size-24" />
            <Wordmark />
          </span>
          <LanguageMenu />
        </header>
        <main id="main-content" className="flex flex-1 items-center justify-center px-16 py-24 tablet:px-40">
          {children}
        </main>
        <footer className="flex h-56 shrink-0 items-center px-16 fga-caption text-admin-text-tertiary tablet:px-40">
          {t('footer.copyright', { year, company: common('appName') })}
        </footer>
      </div>
    </div>
  );
}

function BrandPanel() {
  const t = useTranslations('auth.brand');
  return (
    <aside className="hidden w-auth-panel shrink-0 flex-col bg-surface-brand px-48 py-40 laptop:flex">
      <div className="flex h-40 items-center gap-12 text-text-on-brand">
        <LogoMark className="size-32" />
        <Wordmark size="large" />
      </div>
      <div className="my-auto flex flex-col pb-40">
        <p className="fga-label text-text-on-brand-muted">{t('overline')}</p>
        <p className="mt-12 ui-display text-text-on-brand">
          {t.rich('headline', {
            // The space keeps the words apart for screen readers and copied text; the line break hides it.
            br: () => (
              <>
                {' '}
                <br />
              </>
            ),
          })}
        </p>
        <ul className="mt-32 flex flex-col gap-12">
          {POINTS.map((point) => (
            <li key={point} className="flex items-center gap-12 fg-body-small text-text-on-brand-secondary">
              <CircleCheck
                aria-hidden
                className="size-16 shrink-0 text-text-on-brand-muted"
                strokeWidth={1.75}
              />
              {t(`points.${point}`)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
