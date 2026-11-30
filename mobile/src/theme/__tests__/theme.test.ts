import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';

import { resolveScheme } from '../ThemeProvider';
import {
  hydrateThemePreference,
  readStoredThemePreference,
  useThemePreferenceStore,
} from '../themePreference';
import { palettes } from '../tokens';
import { textStyles } from '../typography';

beforeEach(() => {
  (Storage as unknown as { clearSync: () => void }).clearSync();
  useThemePreferenceStore.setState({ preference: 'system' });
});

describe('theme preference', () => {
  it('defaults to the system appearance', () => {
    expect(readStoredThemePreference()).toBe('system');
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('light');
  });

  it('applies a choice at once and keeps it after a restart', () => {
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme');
    useThemePreferenceStore.getState().setPreference('dark');
    expect(useThemePreferenceStore.getState().preference).toBe('dark');
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');

    // Simulated restart: a fresh store reads the stored value.
    useThemePreferenceStore.setState({ preference: 'system' });
    hydrateThemePreference();
    expect(useThemePreferenceStore.getState().preference).toBe('dark');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });

  it('hands control back to the system for "system"', () => {
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme');
    useThemePreferenceStore.getState().setPreference('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  });

  it('ignores unknown stored values', () => {
    Storage.setItemSync('preferences.theme', 'sepia');
    expect(readStoredThemePreference()).toBe('system');
  });
});

describe('tokens and typography', () => {
  it('defines every colour for both themes', () => {
    expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
  });

  it('uses the dark palette values from the design, not inverted light ones', () => {
    expect(palettes.light.backgroundApp).toBe('#F5F7FA');
    expect(palettes.dark.backgroundApp).toBe('#0B1120');
    expect(palettes.dark.actionPrimary).toBe('#00C2E8');
  });

  it('caps text scaling at 130 % and display styles at 115 %, with tabular numerals', () => {
    expect(textStyles.bodyDefault.maxFontSizeMultiplier).toBe(1.3);
    expect(textStyles.displayTimer.maxFontSizeMultiplier).toBe(1.15);
    expect(textStyles.displayTimer.style.fontVariant).toEqual(['tabular-nums']);
    expect(textStyles.numeralRow.style.fontVariant).toEqual(['tabular-nums']);
    expect(textStyles.bodyStrong.style.fontVariant).toBeUndefined();
    expect(textStyles.labelButton.style).toMatchObject({
      fontFamily: 'Inter_700Bold',
      fontSize: 17,
      lineHeight: 24,
    });
    expect(textStyles.displayHero.style).toMatchObject({ fontFamily: 'Manrope_800ExtraBold', fontSize: 72 });
  });
});
