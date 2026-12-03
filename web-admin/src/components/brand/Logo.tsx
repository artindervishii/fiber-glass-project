import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';

const FIBRES = [
  { cx: 30, cy: 20 },
  { cx: 25, cy: 28.67 },
  { cx: 15, cy: 28.67 },
  { cx: 10, cy: 20 },
  { cx: 15, cy: 11.33 },
] as const;

/**
 * The cable cross-section mark (design/web-admin/assets/logo-mark-on-navy.svg): a ring with six fibres, a cyan
 * centre and one orange fibre. Ring and fibres take the current text colour: white on navy, navy on light
 * surfaces (tablet top bar).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={cn('size-28 shrink-0', className)}>
      <circle cx="20" cy="20" r="17.5" fill="none" stroke="currentColor" strokeWidth="2.17" />
      <circle cx="20" cy="20" r="4.17" className="fill-brand-fiber-cyan" />
      {FIBRES.map((fibre) => (
        <circle key={`${fibre.cx}-${fibre.cy}`} cx={fibre.cx} cy={fibre.cy} r="3.5" fill="currentColor" />
      ))}
      <circle cx="25" cy="11.33" r="3.5" className="fill-brand-safety-orange" />
    </svg>
  );
}

/**
 * "fiberglass-aa" in Manrope 800 with "-aa" in Fiber Cyan; live text as in the asset notes. 17 px next to the
 * 28 px mark (sidebar, top bar), 24 px in the lockup on the sign-in panel.
 */
export function Wordmark({
  size = 'default',
  className,
}: {
  size?: 'default' | 'large';
  className?: string;
}) {
  const t = useTranslations('common');
  return (
    <span
      className={cn(size === 'large' ? 'ui-wordmark-large' : 'ui-wordmark', 'whitespace-nowrap', className)}
    >
      <span className="sr-only">{t('appName')}</span>
      <span aria-hidden>fiberglass</span>
      <span aria-hidden className="text-brand-fiber-cyan">
        -aa
      </span>
    </span>
  );
}
