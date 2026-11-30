import { getCalendars } from 'expo-localization';

/** IANA zone of the phone right now (stored on every event). */
export function deviceTimeZone(): string {
  return getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
}

let employeeZone: string | null = null;

/** The employee's own zone from `/me` (working days are counted in it); the phone's zone until known. */
export function employeeTimeZone(): string {
  return employeeZone ?? deviceTimeZone();
}

export function setEmployeeTimeZone(zone: string | null | undefined): void {
  employeeZone = zone || null;
}
