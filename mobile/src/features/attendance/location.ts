import * as Location from 'expo-location';
import { Platform } from 'react-native';

import type { LocationInput } from '@/offline/outbox';

/**
 * Location is taken once at Start Work and once at Stop Work, in the foreground. Nothing is tracked
 * in between and coordinates are never logged.
 */

/** The drawn "usually 2 to 5 seconds": wait a little longer before offering "Try again". */
export const START_FIX_TIMEOUT_MS = 8_000;
/** Stop is never blocked: the fix runs while the confirmation sheet is open. */
export const STOP_FIX_TIMEOUT_MS = 8_000;
/** A stop may use the phone's last known position when it is at most this old (starts never do). */
export const STOP_LAST_KNOWN_MAX_AGE_MS = 2 * 60_000;
const GEOCODE_TIMEOUT_MS = 4_000;

export type LocationPermission = { status: 'granted' | 'denied' | 'undetermined'; canAskAgain: boolean };

export async function getLocationPermission(): Promise<LocationPermission> {
  const response = await Location.getForegroundPermissionsAsync();
  return { status: response.status, canAskAgain: response.canAskAgain };
}

export async function requestLocationPermission(): Promise<LocationPermission> {
  const response = await Location.requestForegroundPermissionsAsync();
  return { status: response.status, canAskAgain: response.canAskAgain };
}

/** Location switched on in the phone's settings. */
export function locationServicesEnabled(): Promise<boolean> {
  return Location.hasServicesEnabledAsync();
}

/** Android: the system dialog that turns location on. Elsewhere (or if declined) nothing happens. */
export async function askToEnableLocation(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Location.enableNetworkProviderAsync();
  } catch (error) {
    // Declined: the next fix reports that location is still off.
    console.warn('Location was not turned on', error instanceof Error ? error.name : 'unknown');
  }
}

/** Asks only when the system still allows asking; otherwise reports what it is. */
export async function ensureLocationPermission(): Promise<LocationPermission> {
  const current = await getLocationPermission();
  if (current.status === 'granted' || !current.canAskAgain) return current;
  return requestLocationPermission();
}

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export type FixResult =
  | { kind: 'captured'; location: LocationInput & { status: 'CAPTURED' }; coords: Coordinates }
  /** Permission is off: the event says PERMISSION_DENIED. */
  | { kind: 'denied' }
  /** No fix in time, location services off or another failure: the event says UNAVAILABLE. */
  | { kind: 'unavailable'; reason: 'timeout' | 'servicesOff' | 'error' };

class FixTimeout extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new FixTimeout()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function captured(position: Location.LocationObject): FixResult & { kind: 'captured' } {
  const { latitude, longitude, accuracy } = position.coords;
  const accuracyMeters = accuracy === null || accuracy === undefined ? undefined : Math.round(accuracy);
  const coords: Coordinates = {
    latitude,
    longitude,
    ...(accuracyMeters !== undefined ? { accuracyMeters } : {}),
  };
  return { kind: 'captured', location: { status: 'CAPTURED', ...coords }, coords };
}

/** One foreground GPS fix with a timeout. Never asks for permission (the caller decides when). */
export async function captureFix(timeoutMs: number): Promise<FixResult> {
  const permission = await getLocationPermission();
  if (permission.status !== 'granted') return { kind: 'denied' };
  if (!(await Location.hasServicesEnabledAsync())) return { kind: 'unavailable', reason: 'servicesOff' };
  try {
    const position = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      timeoutMs,
    );
    return captured(position);
  } catch (error) {
    if (error instanceof FixTimeout) return { kind: 'unavailable', reason: 'timeout' };
    // The error text can contain provider details; never coordinates. Log the kind only.
    console.warn('Location fix failed', error instanceof Error ? error.name : 'unknown');
    return { kind: 'unavailable', reason: 'error' };
  }
}

/**
 * The end position of a stop: a fresh fix if one comes in time, otherwise the phone's last known
 * position when it is at most two minutes old and says how accurate it is (recorded as captured,
 * with that accuracy). A stop then rarely goes out without a location and into review. With
 * location switched off or not allowed there is no fallback: the user turned it off.
 */
export async function captureStopFix(timeoutMs: number): Promise<FixResult> {
  const fresh = await captureFix(timeoutMs);
  if (fresh.kind !== 'unavailable' || fresh.reason === 'servicesOff') return fresh;
  return (await lastKnownFix(Date.now())) ?? fresh;
}

async function lastKnownFix(nowMs: number): Promise<FixResult | null> {
  try {
    const position = await Location.getLastKnownPositionAsync({ maxAge: STOP_LAST_KNOWN_MAX_AGE_MS });
    if (!position) return null;
    if (nowMs - position.timestamp > STOP_LAST_KNOWN_MAX_AGE_MS) return null;
    const { accuracy } = position.coords;
    if (accuracy === null || accuracy === undefined) return null;
    return captured(position);
  } catch (error) {
    console.warn('Last known position unavailable', error instanceof Error ? error.name : 'unknown');
    return null;
  }
}

export interface ShortAddress {
  /** "Georg-Schumann-Straße 118" */
  street: string;
  /** "04155 Leipzig" */
  place?: string;
}

/**
 * Optional street address for display and for the event. Needs the platform geocoder (usually
 * online); a failure or timeout returns null and never holds up recording.
 */
export async function reverseGeocode(coords: Coordinates): Promise<ShortAddress | null> {
  try {
    const [result] = await withTimeout(
      Location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude }),
      GEOCODE_TIMEOUT_MS,
    );
    if (!result) return null;
    const street = [result.street, result.streetNumber].filter(Boolean).join(' ') || result.name || '';
    const place = [result.postalCode, result.city].filter(Boolean).join(' ');
    if (!street && !place) return null;
    return { street: street || place, ...(street && place ? { place } : {}) };
  } catch (error) {
    // No geocoder or no network: the address is optional by design.
    console.warn('Reverse geocoding unavailable', error instanceof Error ? error.name : 'unknown');
    return null;
  }
}

export function formatAddress(address: ShortAddress): string {
  return address.place ? `${address.street}, ${address.place}` : address.street;
}
