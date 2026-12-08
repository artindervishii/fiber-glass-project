import Storage from 'expo-sqlite/kv-store';

import { onSignedOut } from '@/features/auth/session';

import { parseSplashDebug } from '../debug';
import { chooseSplashVariant, registerSplashSignOut, rememberFirstLaunch } from '../variant';

jest.mock('@/features/auth/session', () => ({ onSignedOut: jest.fn() }));

const BUILD = '1.0.0(7)';
const morning = new Date(2026, 11, 8, 7, 30);
const evening = new Date(2026, 11, 8, 21, 0);
const nextDay = new Date(2026, 11, 9, 6, 45);

describe('splash version', () => {
  beforeEach(() => Storage.clearSync());

  it('plays the first-launch version after install, then the returning one the same day', () => {
    expect(chooseSplashVariant({ reduceMotion: false, now: morning, build: BUILD })).toBe('first');
    rememberFirstLaunch(morning, BUILD);
    expect(chooseSplashVariant({ reduceMotion: false, now: evening, build: BUILD })).toBe('returning');
  });

  it('plays the first-launch version on the first cold start of a day and after an update', () => {
    rememberFirstLaunch(morning, BUILD);
    expect(chooseSplashVariant({ reduceMotion: false, now: nextDay, build: BUILD })).toBe('first');
    expect(chooseSplashVariant({ reduceMotion: false, now: evening, build: '1.0.1(8)' })).toBe('first');
  });

  it('plays the first-launch version once after a sign-out', () => {
    registerSplashSignOut();
    const listener = jest.mocked(onSignedOut).mock.calls[0]![0];
    rememberFirstLaunch(morning, BUILD);
    listener({ userId: 'u1', reason: 'loggedOut' });
    expect(chooseSplashVariant({ reduceMotion: false, now: evening, build: BUILD })).toBe('first');
    rememberFirstLaunch(evening, BUILD);
    expect(chooseSplashVariant({ reduceMotion: false, now: evening, build: BUILD })).toBe('returning');
  });

  it('follows reduced motion first', () => {
    expect(chooseSplashVariant({ reduceMotion: true, now: morning, build: BUILD })).toBe('reduced');
  });

  it('treats an unreadable record as a first launch', () => {
    Storage.setItemSync('splash.lastFirstLaunch', '{not json');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(chooseSplashVariant({ reduceMotion: false, now: morning, build: BUILD })).toBe('first');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('splash debug options', () => {
  it('reads version, freeze time and slow start', () => {
    expect(parseSplashDebug('variant=returning, freeze=470 ,slow=3000')).toEqual({
      variant: 'returning',
      freezeAt: 470,
      freezeInHandoff: -1,
      slowMs: 3000,
    });
    expect(parseSplashDebug('freeze=h230')).toEqual({ freezeAt: -1, freezeInHandoff: 230, slowMs: 0 });
  });

  it('ignores unknown or invalid values', () => {
    const off = { freezeAt: -1, freezeInHandoff: -1, slowMs: 0 };
    expect(parseSplashDebug(undefined)).toEqual(off);
    expect(parseSplashDebug('variant=fancy,freeze=-5,slow=abc,other=1')).toEqual(off);
    expect(parseSplashDebug('freeze=hx')).toEqual(off);
  });
});
