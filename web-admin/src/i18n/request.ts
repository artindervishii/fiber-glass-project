import { getRequestConfig } from 'next-intl/server';
import { cookies, headers } from 'next/headers';
import { installAlbanianDates } from './albanianDates';
import { FORMAT_LOCALES, isLocale, LOCALE_COOKIE, negotiateLocale } from './config';
import { loadMessages } from './messages';
import { TIME_ZONE_COOKIE, validTimeZone } from './timeZone';

// Albanian dates come from our own CLDR data on the server too, so they match the browser's (see albanianDates).
installAlbanianDates();

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(fromCookie)
    ? fromCookie
    : negotiateLocale((await headers()).get('accept-language'));
  return {
    locale: FORMAT_LOCALES[locale],
    messages: await loadMessages(locale),
    timeZone: validTimeZone(cookieStore.get(TIME_ZONE_COOKIE)?.value) ?? 'UTC',
  };
});
