/**
 * The signed-in user's time zone (from GET /me), remembered in a cookie so server and browser format instants
 * the same way. Screens that show another employee's times pass that employee's zone explicitly.
 */
export const TIME_ZONE_COOKIE = 'fg_tz';

export function validTimeZone(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return value;
  } catch {
    return undefined;
  }
}
