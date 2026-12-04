import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { parseTheme, THEME_COOKIE, themeClass } from '@/lib/preferences/theme';
import { AlbanianDatesProvider } from '@/i18n/AlbanianDatesProvider';
import { Providers } from './providers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  return {
    title: { default: t('appName'), template: `%s · ${t('appName')}` },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang={locale} className={themeClass(theme)} suppressHydrationWarning>
      <body>
        <AlbanianDatesProvider>
          <NextIntlClientProvider>
            <Providers theme={theme}>{children}</Providers>
          </NextIntlClientProvider>
        </AlbanianDatesProvider>
      </body>
    </html>
  );
}
