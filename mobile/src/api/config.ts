import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

const BACKEND_PORT = 8080;
const ANDROID_EMULATOR_HOST = '10.0.2.2';
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1']);

/** Dev-only API mocks, enabled with EXPO_PUBLIC_API_MOCKS=1. */
export const MOCKS_ENABLED = process.env.EXPO_PUBLIC_API_MOCKS === '1';

export interface BaseUrlInput {
  envUrl: string | undefined;
  hostUri: string | undefined;
  platform: string;
  isPhysicalDevice: boolean;
}

/**
 * Backend origin (no trailing slash; API paths carry `/api/v1`):
 * 1. EXPO_PUBLIC_API_URL when set;
 * 2. the Android emulator always reaches the host machine through 10.0.2.2;
 * 3. otherwise the host the Expo dev server was reached on, with the backend port.
 * Returns null when nothing applies (e.g. a release build without EXPO_PUBLIC_API_URL).
 */
export function computeApiBaseUrl({
  envUrl,
  hostUri,
  platform,
  isPhysicalDevice,
}: BaseUrlInput): string | null {
  const explicit = envUrl?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  if (platform === 'android' && !isPhysicalDevice) return `http://${ANDROID_EMULATOR_HOST}:${BACKEND_PORT}`;

  const host = hostUri ? hostFromUri(hostUri) : null;
  if (!host) return null;
  if (platform === 'android' && LOOPBACK.has(host) && !isPhysicalDevice) {
    return `http://${ANDROID_EMULATOR_HOST}:${BACKEND_PORT}`;
  }
  return `http://${host.includes(':') ? `[${host}]` : host}:${BACKEND_PORT}`;
}

/** "192.168.1.20:8081" -> "192.168.1.20"; "[::1]:8081" -> "::1". */
function hostFromUri(hostUri: string): string | null {
  const withoutScheme = hostUri.replace(/^[a-z]+:\/\//i, '').split('/')[0] ?? '';
  if (withoutScheme.startsWith('[')) {
    const end = withoutScheme.indexOf(']');
    return end > 0 ? withoutScheme.slice(1, end) : null;
  }
  const host = withoutScheme.split(':')[0];
  return host ? host : null;
}

let cached: string | null | undefined;

export function getApiBaseUrl(): string | null {
  if (cached === undefined) {
    cached = computeApiBaseUrl({
      envUrl: process.env.EXPO_PUBLIC_API_URL,
      hostUri: Constants.expoConfig?.hostUri,
      platform: Platform.OS,
      isPhysicalDevice: Device.isDevice,
    });
  }
  return cached;
}
