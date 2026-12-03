import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { LogoMark, Wordmark } from '@/components/brand/Logo';
import { LanguageMenu } from '@/features/shell/PreferenceControls';

const POINTS = ['attendance', 'approvals', 'leave'] as const;

/**
 * Frame of every sign-in page (Authentication board): the navy brand panel on the left from 1280 px, the
 * language button top right, the card centred, the copyright line at the bottom. Below 1280 px the panel
 * gives way to the lockup in the top row.
 */
export function AuthFrame({ year, children }: { year: number; children: ReactNode }) {
  const t = useTranslations('auth');
  const common = useTranslations('common');
  return (
    <div className="flex min-h-dvh">
      <BrandPanel />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-16 px-16 py-20 tablet:px-40">
          <span className="mr-auto flex items-center gap-10 text-text-primary desktop:hidden">
            <LogoMark />
            <Wordmark />
          </span>
          <LanguageMenu variant="auth" />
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
    <aside className="relative hidden w-auth-panel shrink-0 flex-col overflow-hidden bg-brand-navy px-56 py-48 desktop:flex">
      <StrandArt />
      <div className="relative flex h-40 items-center gap-12 text-text-on-brand">
        <LogoMark className="size-40" />
        <Wordmark size="large" />
      </div>
      <div className="relative mt-120 flex flex-col">
        <p className="ui-overline-large text-brand-fiber-cyan">{t('overline')}</p>
        {/* The drawn second line is wider than the 448 px column; it may run into the right inset. */}
        <p className="mt-16 -mr-40 ui-display text-text-on-brand">
          {t.rich('headline', { br: () => <br /> })}
        </p>
        <ul className="mt-32 flex flex-col gap-12">
          {POINTS.map((point) => (
            <li key={point} className="flex items-center gap-12 fg-body-small text-text-on-brand-secondary">
              <CircleCheck
                aria-hidden
                className="size-18 shrink-0 text-brand-fiber-cyan"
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

/** Fibre strands at the bottom of the panel (assets/strand-sign-in-panel.svg), coloured with tokens. */
function StrandArt() {
  const curve = { fill: 'none', strokeWidth: 2, vectorEffect: 'non-scaling-stroke' } as const;
  return (
    <svg
      aria-hidden
      viewBox="21 1 560 420"
      className="pointer-events-none absolute bottom-0 left-0 h-auto w-full overflow-visible"
    >
      <path
        {...curve}
        transform="translate(1,1) scale(6.1,3.3)"
        d="M 0 100 C 22.951 90.909 32.787 57.576 55.738 51.515 C 78.689 45.455 86.885 18.182 100 0"
        className="stroke-text-on-brand/8"
      />
      <path
        {...curve}
        transform="translate(1,45) scale(6.1,3.18)"
        d="M 0 100 C 24.918 90.566 35.738 55.975 58.689 49.686 C 81.639 43.396 89.836 16.352 100 0"
        className="stroke-brand-fiber-cyan/45"
      />
      <path
        {...curve}
        transform="translate(1,93) scale(6.1,3.02)"
        d="M 0 100 C 26.885 90.066 38.689 53.642 61.639 47.02 C 84.59 40.397 92.131 13.907 100 0"
        className="stroke-brand-fiber-cyan/22"
      />
      <path
        {...curve}
        transform="translate(1,141) scale(6.1,2.86)"
        d="M 0 100 C 28.852 89.51 41.639 51.049 64.59 44.056 C 87.541 37.063 93.77 11.189 100 0"
        className="stroke-text-on-brand/12"
      />
      <circle cx="359" cy="203" r="6" className="fill-brand-fiber-cyan" />
      <circle cx="377" cy="235" r="4.5" className="fill-brand-fiber-cyan/55" />
      <circle cx="395" cy="267" r="4.5" className="fill-brand-safety-orange" />
    </svg>
  );
}
