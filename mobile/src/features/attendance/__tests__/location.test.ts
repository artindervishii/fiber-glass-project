import * as Location from 'expo-location';

import { captureFix, captureStopFix, STOP_LAST_KNOWN_MAX_AGE_MS } from '../location';

jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));

const permission = jest.mocked(Location.getForegroundPermissionsAsync);
const services = jest.mocked(Location.hasServicesEnabledAsync);
const current = jest.mocked(Location.getCurrentPositionAsync);
const lastKnown = jest.mocked(Location.getLastKnownPositionAsync);

const NOW = Date.parse('2026-12-03T09:30:00Z');

function position(ageMs: number, accuracy: number | null): Location.LocationObject {
  return {
    timestamp: NOW - ageMs,
    coords: {
      latitude: 51.3602,
      longitude: 12.3721,
      accuracy,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
  };
}

/** A fresh fix that never arrives within the stop's wait. */
const noFreshFix = () => new Promise<Location.LocationObject>(() => undefined);

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  permission.mockResolvedValue({
    status: 'granted',
    granted: true,
    canAskAgain: true,
    expires: 'never',
  } as Location.LocationPermissionResponse);
  services.mockResolvedValue(true);
  current.mockReset();
  lastKnown.mockReset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('end position of a stop', () => {
  it('uses a fresh fix when one comes in time', async () => {
    current.mockResolvedValue(position(0, 7.6));
    const fix = await captureStopFix(20);
    expect(fix).toMatchObject({ kind: 'captured', location: { status: 'CAPTURED', accuracyMeters: 8 } });
    expect(lastKnown).not.toHaveBeenCalled();
  });

  it('falls back to the last known position when it is at most two minutes old, with its accuracy', async () => {
    current.mockImplementation(noFreshFix);
    lastKnown.mockResolvedValue(position(90_000, 18.4));
    const fix = await captureStopFix(20);
    expect(fix).toEqual({
      kind: 'captured',
      location: { status: 'CAPTURED', latitude: 51.3602, longitude: 12.3721, accuracyMeters: 18 },
      coords: { latitude: 51.3602, longitude: 12.3721, accuracyMeters: 18 },
    });
    expect(lastKnown).toHaveBeenCalledWith({ maxAge: STOP_LAST_KNOWN_MAX_AGE_MS });
  });

  it('does not use a last known position older than two minutes', async () => {
    current.mockImplementation(noFreshFix);
    lastKnown.mockResolvedValue(position(STOP_LAST_KNOWN_MAX_AGE_MS + 1000, 12));
    expect(await captureStopFix(20)).toEqual({ kind: 'unavailable', reason: 'timeout' });
  });

  it('does not use a last known position without an accuracy reading', async () => {
    current.mockImplementation(noFreshFix);
    lastKnown.mockResolvedValue(position(30_000, null));
    expect(await captureStopFix(20)).toEqual({ kind: 'unavailable', reason: 'timeout' });
  });

  it('falls back after a failed fix too, and stays unavailable when there is no last position', async () => {
    current.mockRejectedValue(new Error('provider'));
    lastKnown.mockResolvedValue(null);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await captureStopFix(20)).toEqual({ kind: 'unavailable', reason: 'error' });
    expect(lastKnown).toHaveBeenCalled();
  });

  it('does not fall back when location is switched off or not allowed', async () => {
    services.mockResolvedValue(false);
    lastKnown.mockResolvedValue(position(10_000, 9));
    expect(await captureStopFix(20)).toEqual({ kind: 'unavailable', reason: 'servicesOff' });

    services.mockResolvedValue(true);
    permission.mockResolvedValue({
      status: 'denied',
      granted: false,
      canAskAgain: false,
      expires: 'never',
    } as Location.LocationPermissionResponse);
    expect(await captureStopFix(20)).toEqual({ kind: 'denied' });
    expect(lastKnown).not.toHaveBeenCalled();
  });
});

describe('position at a start', () => {
  it('needs a fresh fix: no fallback to the last known position', async () => {
    current.mockImplementation(noFreshFix);
    lastKnown.mockResolvedValue(position(10_000, 9));
    expect(await captureFix(20)).toEqual({ kind: 'unavailable', reason: 'timeout' });
    expect(lastKnown).not.toHaveBeenCalled();
  });
});
