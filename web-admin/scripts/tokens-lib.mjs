// Pure helpers for scripts/generate-tokens.mjs (kept separate so they can be unit-tested).

/**
 * Token name -> CSS name, keeping the design's prefixes so classes map one-to-one to the names in the design
 * outlines: "Admin/Sidebar/Item Active" -> "admin-sidebar-item-active", "Text/On Brand" -> "text-on-brand",
 * "FGA/Body/Strong" -> "fga-body-strong".
 */
export function kebab(name) {
  return name
    .split(/[/\s_]+/)
    .filter(Boolean)
    .map((word) =>
      word
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/[^A-Za-z0-9-]/g, '')
        .toLowerCase(),
    )
    .filter(Boolean)
    .join('-');
}

/** Name without its group: "Size/Top Bar" -> "top-bar", "Radius/Card" -> "card". */
function leaf(name) {
  return kebab(name.split('/').slice(1).join('/') || name);
}

function hexToRgba(hex, opacity = 1) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = h.length === 8 ? (parseInt(h.slice(6, 8), 16) / 255) * opacity : opacity;
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
}

function px(value) {
  return value === 0 ? '0' : `${value}px`;
}

function textTransform(style) {
  // The admin rules: "Overline is the only all-caps style".
  if (/\/Overline$/.test(style.name ?? ''))
    return `
  text-transform: uppercase;`;
  const value = String(style.case ?? style.textCase ?? '').toUpperCase();
  if (value === 'UPPER') return `\n  text-transform: uppercase;`;
  if (value === 'LOWER') return `\n  text-transform: lowercase;`;
  return '';
}

const FONT_STACKS = {
  Manrope: "'Manrope Variable', 'Manrope', ui-sans-serif, system-ui, sans-serif",
  Inter: "'Inter Variable', 'Inter', ui-sans-serif, system-ui, sans-serif",
};

/**
 * Sizes drawn on the admin boards but missing from the Foundations scale, kept so the screens can be built as
 * drawn instead of being snapped by eye: 10 px gaps (thousands of layers, tokens.json `usage`), icon sizes
 * 14 and 18 (search clear, sidebar and toast icons), the 22 px badge height, 28 px avatars, the 30 px theme
 * switch and 34 px shell controls (sidebar rows, search box, bell, account button), the 36/44/48 px icon
 * tiles of empty and error states, and the sign-in pages' 56 px code boxes, brand panel inset and footer and
 * the 120 px drop from the logo to the panel headline.
 */
const DRAWN_OFF_SCALE_SPACING = [10, 14, 18, 22, 28, 30, 34, 36, 44, 48, 56, 120];

/**
 * Colours to generate. The admin export lists its colours in groups: the shared (mobile) names plus the
 * web-only Admin/ names. Admin/ names that only mirror a shared value are skipped, as the export asks
 * ("use the shared name in code"). Older exports without groups use every colour.
 */
function colorNames(tokens) {
  const all = Object.keys(tokens.color.light);
  const groups = tokens.colorGroups;
  if (!groups) return all;
  const wanted = new Set([...(groups.shared?.names ?? []), ...(groups.admin?.webOnly ?? [])]);
  const missing = [...wanted].filter((name) => !all.includes(name));
  if (missing.length)
    throw new Error(`colorGroups name colours that color.light lacks: ${missing.join(', ')}`);
  return all.filter((name) => wanted.has(name));
}

function layoutTokens(layout) {
  const spacing = [];
  const radius = [];
  const breakpoints = [];
  if (Array.isArray(layout.spacing?.scale)) {
    // Admin export: { spacing: { scale }, radius: { 'Radius/Card': 8 }, sizes: { 'Size/Top Bar': 56 }, breakpoints }
    for (const value of [...layout.spacing.scale, ...DRAWN_OFF_SCALE_SPACING]) {
      if (!spacing.some((s) => s.key === String(value))) {
        spacing.push({ name: `Space/${value}`, key: String(value), value });
      }
    }
    for (const [name, value] of Object.entries(layout.radius ?? {})) {
      if (name === 'note' || typeof value !== 'number') continue;
      radius.push({ name, key: leaf(name), value });
    }
    for (const [name, value] of Object.entries(layout.sizes ?? {})) {
      if (name === 'note') continue;
      if (typeof value !== 'number') throw new Error(`Size ${name} is not a number.`);
      spacing.push({ name, key: leaf(name), value });
    }
    const named = { tablet: 'tablet', desktop: 'desktop', desktopLarge: 'wide' };
    for (const [name, value] of Object.entries(layout.breakpoints ?? {})) {
      if (name in named && typeof value === 'number') breakpoints.push({ name, key: named[name], value });
    }
  } else {
    // Mobile export: flat { 'Space/4': 4, 'Radius/Card': 16, 'Size/Button': 56 }
    for (const [name, value] of Object.entries(layout)) {
      const group = name.split('/')[0];
      if (group === 'Space' || group === 'Size') spacing.push({ name, key: leaf(name), value });
      else if (group === 'Radius') radius.push({ name, key: leaf(name), value });
      else
        throw new Error(
          `Unknown layout token group "${group}" in ${name}: teach scripts/tokens-lib.mjs about it.`,
        );
    }
  }
  const byValue = (a, b) => a.value - b.value || a.key.localeCompare(b.key);
  return {
    spacing: spacing.sort(byValue),
    radius: radius.sort(byValue),
    breakpoints: breakpoints.sort(byValue),
  };
}

/**
 * A layer colour as CSS: the theme variable of the colour token with that light value (so shadows follow the
 * theme), with the opacity mixed in; otherwise the literal colour.
 */
const SHADOW_COLOR_PREFERENCE = ['Surface/Default', 'Brand/Navy', 'Brand/Fiber Cyan', 'Accent/Subtle'];

function layerColor(hex, opacity, colors) {
  const candidates = colors.filter((c) => c.light === hex.toUpperCase());
  const rank = (c) => {
    const preferred = SHADOW_COLOR_PREFERENCE.indexOf(c.name);
    if (preferred >= 0) return preferred;
    return SHADOW_COLOR_PREFERENCE.length + (c.light === c.dark ? 0 : 1);
  };
  const match = candidates.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))[0];
  const alpha = opacity ?? 1;
  if (!match) return hexToRgba(hex, alpha);
  const variable = `var(--fg-color-${match.slug})`;
  return alpha >= 1
    ? variable
    : `color-mix(in srgb, ${variable} ${Math.round(alpha * 1000) / 10}%, transparent)`;
}

function shadowTokens(elevation, colors) {
  const shadows = [];
  for (const [name, e] of Object.entries(elevation ?? {})) {
    if (e === null || name === 'observedShadows') continue;
    const layers = Array.isArray(e.layers) ? e.layers : [e];
    const value = layers
      .map((l) => {
        const color = layerColor(l.color, l.opacity, colors);
        if (l.x === undefined && l.y === undefined && l.blur === undefined) {
          return `0 0 0 ${px(l.spread ?? 0)} ${color}`;
        }
        return `${px(l.x ?? 0)} ${px(l.y ?? 0)} ${px(l.blur ?? 0)}${l.spread ? ` ${px(l.spread)}` : ''} ${color}`;
      })
      .join(', ');
    shadows.push({ name, key: kebab(name.replace(/([a-z])([A-Z])/g, '$1 $2')), value });
  }
  return shadows;
}

/** Checks the export and returns the pieces both outputs need. */
export function readDesign(tokens, textStyles) {
  const light = tokens.color?.light;
  const dark = tokens.color?.dark;
  if (!light || !dark) throw new Error('tokens.json has no color.light / color.dark.');
  const names = colorNames(tokens);
  const missingDark = names.filter((name) => !(name in dark));
  if (missingDark.length) {
    throw new Error(`Colours without a dark value: ${missingDark.join(', ')}; fix the design export first.`);
  }
  const colors = names.sort().map((name) => ({
    name,
    slug: kebab(name),
    light: light[name].toUpperCase(),
    dark: dark[name].toUpperCase(),
  }));
  const slugs = new Set();
  for (const c of colors) {
    if (slugs.has(c.slug)) throw new Error(`Two colour tokens map to "${c.slug}".`);
    slugs.add(c.slug);
  }

  const { spacing, radius, breakpoints } = layoutTokens(tokens.layout ?? {});
  const shadows = shadowTokens(tokens.elevation, colors);

  const styles = Object.entries(textStyles.styles ?? {}).map(([name, s]) => {
    if (!(s.fontFamily in FONT_STACKS)) {
      throw new Error(`Text style ${name} uses font "${s.fontFamily}": add it to FONT_STACKS and load it.`);
    }
    return { name, key: kebab(name), ...s };
  });

  return { colors, spacing, radius, shadows, breakpoints, styles };
}

function colorVars(colors, scheme, indent = '  ') {
  return colors.map((c) => `${indent}--fg-color-${c.slug}: ${c[scheme]};`).join('\n');
}

/** Tailwind v4 theme: semantic colours switch with the theme through CSS variables. */
export function renderCss(design, header) {
  const { colors, spacing, radius, shadows, breakpoints, styles } = design;
  const families = [...new Set(styles.map((s) => s.fontFamily))].sort();
  const breakpointBlock = breakpoints.length
    ? `\n  --breakpoint-*: initial;\n${breakpoints.map((b) => `  --breakpoint-${b.key}: ${px(b.value)};`).join('\n')}\n`
    : '';
  return `/* ${header} */

@theme inline {
  --color-*: initial;
${colors.map((c) => `  --color-${c.slug}: var(--fg-color-${c.slug});`).join('\n')}

  --shadow-*: initial;
${shadows.map((s) => `  --shadow-${s.key}: ${s.value};`).join('\n')}
}

@theme {
  --spacing-*: initial;
  --spacing-0: 0;
${spacing.map((s) => `  --spacing-${s.key}: ${px(s.value)};`).join('\n')}

  --radius-*: initial;
  --radius-none: 0;
${radius.map((r) => `  --radius-${r.key}: ${px(r.value)};`).join('\n')}
  --radius-full: 9999px;
${breakpointBlock}
  --text-*: initial;

  --font-*: initial;
${families.map((f) => `  --font-${kebab(f)}: ${FONT_STACKS[f]};`).join('\n')}
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

:root {
  color-scheme: light;
${colorVars(colors, 'light')}
}

:root.dark {
  color-scheme: dark;
${colorVars(colors, 'dark')}
}

@media (prefers-color-scheme: dark) {
  :root:not(.light) {
    color-scheme: dark;
${colorVars(colors, 'dark', '    ')}
  }
}

${styles
  .map(
    (s) => `/* ${s.name}${s.use ? `: ${s.use}` : ''} */
@utility ${s.key} {
  font-family: var(--font-${kebab(s.fontFamily)});
  font-weight: ${s.fontWeight};
  font-size: ${px(s.fontSize)};
  line-height: ${px(s.lineHeight)};
  letter-spacing: ${px(s.letterSpacing ?? 0)};${textTransform(s)}
}`,
  )
  .join('\n\n')}
`;
}

/** Token names for TypeScript (charts and anything that needs a colour as a value). */
export function renderTs(design, header) {
  const { colors, spacing, radius, shadows, breakpoints, styles } = design;
  return `// ${header}

/** Colour token name -> CSS variable that follows the active theme. */
export const colorVar = {
${colors.map((c) => `  '${c.name}': 'var(--fg-color-${c.slug})',`).join('\n')}
} as const;

export type ColorToken = keyof typeof colorVar;

/** Text style utilities: \`className={textStyle['FGA/Heading/Page']}\` or the class itself. */
export const textStyle = {
${styles.map((s) => `  '${s.name}': '${s.key}',`).join('\n')}
} as const;

export type TextStyle = keyof typeof textStyle;

/** Breakpoints in px (min-width), as drawn. */
export const breakpoints = {
${breakpoints.map((b) => `  ${b.key}: ${b.value},`).join('\n')}
} as const;

/** Theme keys, for tailwind-merge and the token-usage test. */
export const themeKeys = {
  color: [${colors.map((c) => `'${c.slug}'`).join(', ')}],
  spacing: [${spacing.map((s) => `'${s.key}'`).join(', ')}],
  radius: ['none', ${radius.map((r) => `'${r.key}'`).join(', ')}, 'full'],
  shadow: [${shadows.map((s) => `'${s.key}'`).join(', ')}],
  textStyle: [${styles.map((s) => `'${s.key}'`).join(', ')}],
} as const;
`;
}
