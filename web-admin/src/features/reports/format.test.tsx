import { renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import type { FormatLocale } from '@/i18n/config';
import { messages } from '@/test/render';
import { steadyRange, useFormat } from './format';

const THIN = '\u2009';

function formatIn(locale: FormatLocale) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Europe/Berlin">
      {children}
    </NextIntlClientProvider>
  );
  return renderHook(() => useFormat(), { wrapper }).result.current;
}

describe('date ranges', () => {
  it('writes the same text whichever runtime formatted the range', () => {
    // What Node (server) and Chrome (browser) return for the same ranges in English.
    expect(steadyRange('1–5 Dec 2026')).toBe(steadyRange('1 – 5 Dec 2026'));
    expect(steadyRange(`30 Nov${THIN}–${THIN}6 Dec 2026`)).toBe(steadyRange('30 Nov – 6 Dec 2026'));
    expect(steadyRange('30 Nov – 6 Dec 2026')).toBe(`30 Nov${THIN}–${THIN}6 Dec 2026`);
    // Hyphens inside names are not separators.
    expect(steadyRange('FTTH Leipzig-Gohlis')).toBe('FTTH Leipzig-Gohlis');
  });

  it('formats ranges with the fixed separator in English and German', () => {
    const en = formatIn('en-GB');
    expect(en.range('2026-12-01', '2026-12-05')).toBe(`1${THIN}–${THIN}5 Dec 2026`);
    expect(en.range('2026-11-30', '2026-12-06')).toBe(`30 Nov${THIN}–${THIN}6 Dec 2026`);
    expect(en.range('2026-12-28', '2027-01-03')).toBe(`28 Dec 2026${THIN}–${THIN}3 Jan 2027`);
    expect(en.range('2026-12-04', '2026-12-04')).toBe('Fri, 4 Dec 2026');

    const de = formatIn('de');
    expect(de.range('2026-11-30', '2026-12-06')).toBe(`30. Nov.${THIN}–${THIN}6. Dez. 2026`);
  });
});
