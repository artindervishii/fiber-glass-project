// The app's design tokens. Since phase 3 this file is the source (CLAUDE.md "Visual direction"); the design
// export in design/ is the starting point, not something to regenerate from. Change values here, keep the
// names: features read them through `useTheme()`.
//
// Contrast (checked in __tests__/theme.test.ts): every text colour is at least 4.5:1 on the surfaces it sits
// on, control borders and status icons at least 3:1.

export const palettes = {
  light: {
    // ---- Neutral surfaces (they do most of the work)
    /** Screen background. */
    backgroundApp: '#F5F7FA',
    /** Cards and grouped lists. */
    surfaceDefault: '#FFFFFF',
    /** Floating layers: sheets, dialogs, menus. */
    surfaceRaised: '#FFFFFF',
    /** Tracks, read-only fields, skeletons. */
    surfaceSunken: '#EEF1F5',
    /** Pressed rows and cards. */
    surfacePressed: '#E7EBF0',
    /** Brand navy surface: avatars and the sign-in screen only, never a data card. */
    surfaceBrand: '#0B1426',

    // ---- Text
    textPrimary: '#0B1426',
    textSecondary: '#475569',
    textTertiary: '#5A687C',
    /** Disabled labels: still readable (3:1 on the disabled fill). */
    textDisabled: '#7B8798',
    /** Small selection details only (never body text or large fills). */
    textAccent: '#007A99',
    textAccentOnSubtle: '#006C87',

    // ---- Borders
    /** Card outlines and dividers. */
    borderDefault: '#DCE1E8',
    /** Control boundaries (inputs, outline buttons, radios, switches off): 3:1 on surfaces. */
    borderStrong: '#8290A3',
    /** Focus ring (cyan). */
    borderFocus: '#007A99',

    // ---- Actions: navy is the primary action and the selected state
    actionPrimary: '#0B1426',
    actionPrimaryPressed: '#26324A',
    actionOnPrimary: '#FFFFFF',
    /** Tonal secondary button. */
    actionSecondary: '#E9EDF2',
    actionSecondaryPressed: '#DCE1E8',
    actionDisabled: '#E6EAF0',

    // ---- Accent (cyan): focus, small selection details, the logo
    accentDefault: '#007A99',
    accentSubtle: '#E6F3F7',

    // ---- Semantic status: a colour for dots/icons/fills, a text colour and a subtle tint
    statusSuccess: '#15803D',
    statusSuccessPressed: '#166534',
    statusOnSuccess: '#FFFFFF',
    statusSuccessText: '#166534',
    statusSuccessSubtle: '#E8F5EC',
    statusWarning: '#C26A04',
    statusWarningPressed: '#A85C04',
    statusWarningText: '#9A4A07',
    statusWarningSubtle: '#FDF2E3',
    statusDanger: '#DC2626',
    statusDangerPressed: '#B91C1C',
    statusDangerText: '#B91C1C',
    statusDangerSubtle: '#FCECEC',
    statusDangerSubtlePressed: '#F8D7D7',
    /** Label on a solid red (confirming) button. */
    statusOnDanger: '#FFFFFF',
    statusNeutral: '#64748B',
    statusNeutralSubtle: '#EDF0F4',
    /** The "live" dot of a running timer. */
    statusLiveDot: '#16A34A',

    // ---- Inverse surface (toasts)
    inverseSurface: '#111B2E',
    inverseText: '#F1F5F9',
    inverseTextSecondary: '#A9B4C4',
    inverseSuccess: '#4ADE80',
    inverseDanger: '#F87171',
    inverseAccent: '#7DD8EE',

    // ---- Overlays
    overlayScrim: '#060B1699',

    // ---- Brand
    brandNavy: '#0B1426',
    brandFiberCyan: '#00C2E8',
    /** Logo detail only. */
    brandSafetyOrange: '#FF8A00',
    /** White of the logo on the splash's navy: the same in both themes (unlike textOnBrand). */
    brandWhite: '#FFFFFF',

    // ---- Fibre strands behind the sign-in logo (design/assets/strand-login-header.svg). Drawn on navy as
    // cyan 45 %, white 12 % and white 8 %; on the light screen navy and cyan take their place, as faint.
    signInStrandLit: '#00C2E866',
    signInStrandLine: '#0B14261A',
    signInStrandFaint: '#0B142612',
    /** The light resting on the lit strand. */
    signInStrandDot: '#00C2E8',

    // ---- Text and details on a navy brand surface (sign-in screen, avatars)
    textOnBrand: '#FFFFFF',
    textOnBrandSecondary: '#C7D0DE',
    textOnBrandMuted: '#A8B3C7',
    textOnBrandIdle: '#7E8DA6',
    overlayOnBrandDivider: '#FFFFFF29',
    overlayOnBrandChip: '#FFFFFF24',
    /** Legacy (phase 1 navigation): cyan on navy. */
    navigationActiveIcon: '#00C2E8',
    /** Legacy (phase 1 navigation pill); the tab bar no longer draws a pill. */
    navigationActivePill: '#0B1426',
  },
  dark: {
    // Blue-grey surfaces in three tonal levels: background → surface → raised. Never pure black or white.
    backgroundApp: '#0F151F',
    surfaceDefault: '#171F2B',
    surfaceRaised: '#1F2836',
    surfaceSunken: '#131A25',
    surfacePressed: '#232D3B',
    surfaceBrand: '#172238',

    textPrimary: '#E8EDF4',
    textSecondary: '#B0BBCA',
    textTertiary: '#929EB0',
    textDisabled: '#68758A',
    textAccent: '#3CCBEB',
    textAccentOnSubtle: '#3CCBEB',

    borderDefault: '#283242',
    borderStrong: '#647287',
    borderFocus: '#3CCBEB',

    // Inverted primary, as on the dashboard: an off-white fill with navy text.
    actionPrimary: '#E8EDF4',
    actionPrimaryPressed: '#C9D2DE',
    actionOnPrimary: '#0B1426',
    actionSecondary: '#242E3C',
    actionSecondaryPressed: '#2E3949',
    actionDisabled: '#232C39',

    accentDefault: '#3CCBEB',
    accentSubtle: '#112C36',

    statusSuccess: '#22C55E',
    statusSuccessPressed: '#16A34A',
    statusOnSuccess: '#04210F',
    statusSuccessText: '#5FD98C',
    statusSuccessSubtle: '#14281E',
    statusWarning: '#F59E0B',
    statusWarningPressed: '#D97706',
    statusWarningText: '#F2B657',
    statusWarningSubtle: '#2E2414',
    statusDanger: '#DC2626',
    statusDangerPressed: '#B91C1C',
    statusDangerText: '#F58A8A',
    statusDangerSubtle: '#341A1E',
    statusDangerSubtlePressed: '#45212A',
    statusOnDanger: '#FFFFFF',
    statusNeutral: '#8D99AB',
    statusNeutralSubtle: '#212A37',
    statusLiveDot: '#4ADE80',

    // Inverse in dark mode is the light surface.
    inverseSurface: '#E8EDF4',
    inverseText: '#0B1426',
    inverseTextSecondary: '#475569',
    inverseSuccess: '#15803D',
    inverseDanger: '#B91C1C',
    inverseAccent: '#006C87',

    overlayScrim: '#03060BB3',

    brandNavy: '#0B1426',
    brandFiberCyan: '#00C2E8',
    brandSafetyOrange: '#FF8A00',
    brandWhite: '#FFFFFF',

    // As drawn on the navy header.
    signInStrandLit: '#00C2E873',
    signInStrandLine: '#FFFFFF1F',
    signInStrandFaint: '#FFFFFF14',
    signInStrandDot: '#00C2E8',

    textOnBrand: '#E8EDF4',
    textOnBrandSecondary: '#C7D0DE',
    textOnBrandMuted: '#A8B3C7',
    textOnBrandIdle: '#7E8DA6',
    overlayOnBrandDivider: '#FFFFFF29',
    overlayOnBrandChip: '#FFFFFF24',
    navigationActiveIcon: '#00C2E8',
    navigationActivePill: '#172238',
  },
} as const;

export type ColorName = keyof (typeof palettes)['light'];
export type Palette = Record<ColorName, string>;

/**
 * The 4 px spacing scale. `2` and `6` remain for hairline adjustments inside components; layout uses
 * multiples of 4.
 */
export const space = {
  2: 2,
  4: 4,
  6: 6,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
  40: 40,
  48: 48,
} as const;

/**
 * Radius: 6 for small elements (chips, badges, day cells), 8 for buttons, inputs and menus, 12 for cards,
 * sheets and dialogs. `full` only for avatars, dots and switches. No pill-shaped buttons.
 */
export const radius = {
  chip: 6,
  control: 8,
  card: 12,
  sheet: 12,
  /** Same as `card`; kept for screens that still name the hero. */
  hero: 12,
  full: 999,
} as const;

export const size = {
  /** Screen padding. */
  screenMargin: 20,
  /** Standalone icons (tab bar, icon buttons). */
  icon: 24,
  /** Icons next to body text and in rows. */
  iconMd: 20,
  /** Icons in chips, captions and banners' small print. */
  iconSm: 16,
  statusChip: 24,
  /** Minimum touch target. */
  touchMinimum: 48,
  /** Tab bar height above the bottom inset. */
  tabBar: 56,
  /** Buttons. */
  button: 48,
  /** Start, Stop, Break and Resume. */
  buttonHero: 56,
  choiceChip: 48,
  header: 56,
  input: 48,
  /** Rows in grouped lists. */
  listRow: 56,
} as const;

/**
 * Shadows (React Native `boxShadow`) only on floating layers: sheets, dialogs, menus and toasts. Cards use a
 * 1 px border or a tonal surface instead. Dark mode needs a deeper shadow to read at all.
 */
export const elevations = {
  light: {
    overlay: '0px 12px 32px rgba(11, 20, 38, 0.16)',
    toast: '0px 8px 24px rgba(11, 20, 38, 0.24)',
  },
  dark: {
    overlay: '0px 12px 32px rgba(0, 0, 0, 0.45)',
    toast: '0px 8px 24px rgba(0, 0, 0, 0.5)',
  },
} as const;

export type Elevation = Record<keyof (typeof elevations)['light'], string>;

export type FontFamilyName = 'Manrope' | 'Inter';
export type FontWeight = 400 | 500 | 600 | 700 | 800;

export interface RawTextStyle {
  fontFamily: FontFamilyName;
  fontWeight: FontWeight;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
}

const manrope = (fontWeight: FontWeight, fontSize: number, lineHeight: number, letterSpacing = 0) =>
  ({ fontFamily: 'Manrope', fontWeight, fontSize, lineHeight, letterSpacing }) as const;
const inter = (fontWeight: FontWeight, fontSize: number, lineHeight: number, letterSpacing = 0) =>
  ({ fontFamily: 'Inter', fontWeight, fontSize, lineHeight, letterSpacing }) as const;

/**
 * Text roles. Manrope 600 for page and section titles, Inter for everything else: 400 body, 500 labels and
 * emphasis, 600 for the numbers that matter. Sizes: 12, 13, 14, 15, 16, 17 for text; 18, 20, 24 for titles;
 * 20, 28, 40 for numbers. Roles that show changing numbers use tabular figures (see typography.ts).
 */
export const textRoles = {
  // ---- Titles (Manrope 600)
  /** Tab screen title ("Hours", "Profile"). */
  titleLarge: manrope(600, 24, 30, -0.2),
  /** Result titles ("Request sent"). */
  headingH1: manrope(600, 24, 30, -0.2),
  /** Greeting, sheet and dialog titles, state titles. */
  headingH2: manrope(600, 20, 26, -0.1),
  /** Title bar with a back button. */
  headingScreen: manrope(600, 18, 24),
  /** Section titles inside a screen or card (month name in the date sheet). */
  headingTitle: manrope(600, 17, 24),

  // ---- Body (Inter)
  /** Long text. */
  bodyLarge: inter(400, 17, 24),
  /** Body text. */
  bodyDefault: inter(400, 15, 22),
  /** Body text with emphasis. */
  bodyMedium: inter(500, 15, 22),
  /** Row titles and values. */
  bodyStrong: inter(500, 15, 22),
  /** Banner text, hero sub line. */
  bodySmall: inter(400, 14, 20),
  /** Text typed into inputs. */
  bodyInput: inter(400, 16, 22),

  // ---- Labels (Inter 500, captions 400)
  /** Label above an input. */
  labelField: inter(500, 14, 20),
  /** Chips and small section labels. */
  labelSection: inter(500, 13, 18),
  /** Captions, helper and error text. */
  labelCaption: inter(400, 13, 18),
  /** Section label above a grouped list ("Settings"). */
  labelGroup: inter(500, 13, 18),
  /** Tab bar labels. */
  labelTab: inter(500, 12, 16),
  /** Segmented control and choice chip labels. */
  labelControl: inter(500, 15, 20),
  /** Start, Stop, Break and Resume (56 px buttons). */
  labelButtonHero: inter(500, 17, 24),
  /** Buttons (48 px). */
  labelButton: inter(500, 16, 22),
  /** Compact buttons that sit two to a row. */
  labelButtonCompact: inter(500, 15, 20),
  /** Notification and row titles. */
  titleRow: inter(500, 15, 22),
  /** Banner and toast titles. */
  titleBanner: inter(500, 14, 20),
  /** Value on a settings row ("English"). */
  valueSetting: inter(400, 15, 20),
  /** Week strand day labels. */
  labelStrandDay: inter(500, 12, 16),
  /** Week strand values ("8:27"). */
  labelStrandValue: inter(500, 13, 16),
  /** Unread count badge. */
  labelBadge: inter(500, 12, 16),

  // ---- Numbers (Inter, tabular)
  /** Day total on the Home card ("7:42"). */
  displayHero: inter(600, 40, 48, -0.6),
  /** Running timer ("04:02:18"). */
  displayTimer: inter(600, 40, 48, -0.6),
  /** Card totals and balances ("25:19", "26"). */
  displayNumeral: inter(600, 28, 34, -0.3),
  /** Start, end and break values on the completed card. */
  displayStat: inter(500, 20, 26),
  /** Day of month on a timesheet row. */
  numeralDay: inter(500, 20, 24),
  /** Totals on rows and the week card ("8:52"). */
  numeralRow: inter(600, 17, 22),
  /** Durations and totals inside body text or rows. */
  numeralBody: inter(500, 15, 22),
  /** Durations and dates in captions and tables. */
  numeralCaption: inter(400, 13, 18),

  // ---- Logo
  /** Logo wordmark ("fiberglass-aa"): part of the logo, unchanged. */
  wordmark: manrope(800, 30, 36, -0.8),
} as const satisfies Record<string, RawTextStyle>;

export type TextVariant = keyof typeof textRoles;
