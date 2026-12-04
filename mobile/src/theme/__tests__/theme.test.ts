import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';

import { buildTheme, resolveScheme } from '../ThemeProvider';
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

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const [r, g, b] = (hex.slice(1, 7).match(/../g) ?? []).map((pair) => {
    const v = parseInt(pair, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const SCHEMES = ['light', 'dark'] as const;
const SURFACES = ['backgroundApp', 'surfaceDefault', 'surfaceRaised', 'surfaceSunken'] as const;

describe('tokens and typography', () => {
  it('defines every colour for both themes', () => {
    expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
  });

  it.each(SCHEMES)('keeps text at 4.5:1 or more on every %s surface', (scheme) => {
    const p = palettes[scheme];
    const texts = [
      'textPrimary',
      'textSecondary',
      'textTertiary',
      'statusSuccessText',
      'statusWarningText',
      'statusDangerText',
    ] as const;
    for (const text of texts) {
      for (const surface of SURFACES) {
        expect({ text, surface, ratio: contrast(p[text], p[surface]) >= 4.5 }).toEqual({
          text,
          surface,
          ratio: true,
        });
      }
    }
    // Status text on its own tint (chips, banners) and labels on filled buttons.
    for (const tone of ['Success', 'Warning', 'Danger'] as const) {
      expect(contrast(p[`status${tone}Text`], p[`status${tone}Subtle`])).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(p.textSecondary, p.statusNeutralSubtle)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.actionOnPrimary, p.actionPrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.textPrimary, p.actionSecondary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.inverseText, p.inverseSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.statusOnDanger, p.statusDanger)).toBeGreaterThanOrEqual(4.5);
    // Info banner and accent chip text on the accent tint; text on the selected date-range band.
    expect(contrast(p.textAccentOnSubtle, p.accentSubtle)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.textPrimary, p.actionSecondaryPressed)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SCHEMES)('keeps control borders, status icons and focus at 3:1 in %s', (scheme) => {
    const p = palettes[scheme];
    for (const color of [
      'borderStrong',
      'borderFocus',
      'statusSuccess',
      'statusWarning',
      'statusDanger',
      'statusNeutral',
      'statusLiveDot',
    ] as const) {
      expect({ color, ok: contrast(p[color], p.surfaceDefault) >= 3 }).toEqual({ color, ok: true });
    }
    // The accent marks small selection details (tab indicator, today on the strand).
    expect(contrast(p.accentDefault, p.surfaceDefault)).toBeGreaterThanOrEqual(3);
    // Toast icons on the inverse surface.
    for (const color of ['inverseSuccess', 'inverseDanger', 'inverseTextSecondary'] as const) {
      expect({ color, ok: contrast(p[color], p.inverseSurface) >= 3 }).toEqual({ color, ok: true });
    }
    // Disabled stays readable.
    expect(contrast(p.textDisabled, p.actionDisabled)).toBeGreaterThanOrEqual(3);
  });

  it('inverts the primary action in dark mode: an off-white fill with navy text', () => {
    expect(palettes.light.actionPrimary).toBe(palettes.light.brandNavy);
    expect(palettes.dark.actionOnPrimary).toBe(palettes.dark.brandNavy);
    expect(luminance(palettes.dark.actionPrimary)).toBeGreaterThan(0.75);
  });

  it('uses blue-grey dark surfaces in rising tonal levels, never pure black or white', () => {
    const p = palettes.dark;
    const levels = [p.backgroundApp, p.surfaceDefault, p.surfaceRaised].map(luminance);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    for (const value of Object.values(p)) {
      expect(value.slice(0, 7)).not.toBe('#000000');
    }
    expect(p.textPrimary).not.toBe('#FFFFFF');
  });

  it('uses the shape scale: 6 small, 8 controls, 12 cards and sheets', () => {
    const theme = buildTheme('light');
    expect(theme.radius).toMatchObject({ chip: 6, control: 8, card: 12, sheet: 12 });
    expect(theme.size).toMatchObject({ button: 48, buttonHero: 56, touchMinimum: 48, screenMargin: 20 });
    expect(Object.values(theme.space).filter((v) => v >= 8 && v % 4 !== 0)).toEqual([]);
  });

  it('sets Manrope 600 titles, Inter 400/500 text and tabular numbers', () => {
    expect(textStyles.titleLarge.style.fontFamily).toBe('Manrope_600SemiBold');
    expect(textStyles.headingH2.style.fontFamily).toBe('Manrope_600SemiBold');
    expect(textStyles.bodyDefault.style.fontFamily).toBe('Inter_400Regular');
    expect(textStyles.labelButton.style).toMatchObject({ fontFamily: 'Inter_500Medium', fontSize: 16 });
    expect(textStyles.displayTimer.style).toMatchObject({ fontFamily: 'Inter_600SemiBold', fontSize: 40 });
    for (const variant of [
      'displayTimer',
      'displayHero',
      'numeralRow',
      'numeralBody',
      'labelBadge',
    ] as const) {
      expect(textStyles[variant].style.fontVariant).toEqual(['tabular-nums']);
    }
    expect(textStyles.bodyStrong.style.fontVariant).toBeUndefined();
  });

  it('caps text scaling at 130 % and large numbers at 115 %', () => {
    expect(textStyles.bodyDefault.maxFontSizeMultiplier).toBe(1.3);
    expect(textStyles.displayTimer.maxFontSizeMultiplier).toBe(1.15);
  });
});
