import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { containerKeys } from './layout';
import { breakpoints, colorVar, themeKeys } from './tokens';

const SRC = join(__dirname, '..');
const THEME = __dirname;
const COLOR_UTILITIES =
  'bg|text|border|border-[trblxy]|ring|ring-offset|outline|fill|stroke|divide|from|via|to|decoration|placeholder|caret|accent|shadow';
const SPACING_UTILITIES =
  'p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y|w|h|size|min-w|min-h|max-w|max-h|top|right|bottom|left|inset|inset-x|inset-y|start|end|translate-x|translate-y|scroll-m|scroll-mt|scroll-p|scroll-pt|basis|indent';
/** Tailwind's own values for spacing utilities that are not tokens. */
const SPACING_KEYWORDS = new Set([
  'auto',
  'full',
  'screen',
  'svh',
  'dvh',
  'lvh',
  'min',
  'max',
  'fit',
  'px',
  'none',
  'prose',
]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.startsWith(THEME) ? [path] : [];
  });
}

const css = readFileSync(join(THEME, 'tokens.css'), 'utf8');
const typography = readFileSync(join(THEME, 'typography.css'), 'utf8');
const layout = readFileSync(join(THEME, 'layout.css'), 'utf8');
const defined = (prefix: string, text = css) =>
  [...text.matchAll(new RegExp(`--${prefix}-([a-z0-9-]+):`, 'g'))].map((m) => m[1]!).filter((n) => n !== '*');

describe('the token source', () => {
  it('lists the same names in tokens.ts as in the CSS', () => {
    expect([...themeKeys.color].sort()).toEqual(defined('color').sort());
    expect([...themeKeys.spacing].sort()).toEqual(defined('spacing').sort());
    expect([...themeKeys.radius].sort()).toEqual(defined('radius').sort());
    expect([...themeKeys.shadow].sort()).toEqual(defined('shadow').sort());
    expect([...containerKeys].sort()).toEqual(defined('container', layout).sort());
    const roles = [...typography.matchAll(/@utility (fga?-[a-z-]+)/g)].map((m) => m[1]!);
    expect([...themeKeys.textStyle].sort()).toEqual(roles.sort());
    for (const [name, value] of Object.entries(breakpoints)) {
      expect(css).toContain(`--breakpoint-${name}: ${value}px;`);
    }
  });

  it('gives every colour a light and a dark value', () => {
    for (const name of themeKeys.color) {
      expect(css).toContain(`--color-${name}: var(--fg-color-${name});`);
      expect(css).toMatch(
        new RegExp(`--fg-color-${name}: (light-dark\\(#[0-9a-f]{6,8}, #[0-9a-f]{6,8}\\)|#[0-9a-f]{6,8});`),
      );
    }
    for (const value of Object.values(colorVar)) {
      expect(themeKeys.color).toContain(value.slice('var(--fg-color-'.length, -1));
    }
  });
});

const colors = new Set<string>(themeKeys.color);
const families = new Set([...colors].map((c) => c.split('-')[0]!));
const styles = new Set<string>(themeKeys.textStyle);
const shadows = new Set<string>(themeKeys.shadow);
const spacing = new Set<string>([...themeKeys.spacing, ...containerKeys]);
const radii = new Set<string>(themeKeys.radius);

describe('token usage', () => {
  const files = sourceFiles(SRC);

  it('uses only colour tokens that exist', () => {
    const unknown: string[] = [];
    const pattern = new RegExp(
      `(?<![\\w-])(?:[a-z-]+:)*(${COLOR_UTILITIES})-([a-z][a-z0-9-]*)(?:/\\d+)?(?![\\w-])`,
      'g',
    );
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(pattern)) {
        const name = match[2]!;
        if (match[1] === 'shadow' && shadows.has(name)) continue;
        if (!families.has(name.split('-')[0]!)) continue;
        if (!colors.has(name)) unknown.push(`${file.slice(SRC.length + 1)}: ${match[0]}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('uses only text roles that exist', () => {
    const unknown: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(?<![\w-])(fga?-[a-z][a-z0-9-]*)/g)) {
        if (!styles.has(match[1]!)) unknown.push(`${file.slice(SRC.length + 1)}: ${match[1]}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('uses only spacing and sizes on the scale (an unknown one silently does nothing)', () => {
    const unknown: string[] = [];
    // Longest names first, so `gap-x-4` is read as gap-x + 4, not gap + x-4.
    const utilities = SPACING_UTILITIES.split('|')
      .sort((a, b) => b.length - a.length)
      .join('|');
    const pattern = new RegExp(`(?<=["'\`\\s{(:])-?(${utilities})-([a-z0-9][a-z0-9-]*)(?=["'\`\\s})])`, 'g');
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(pattern)) {
        const value = match[2]!;
        if (spacing.has(value) || SPACING_KEYWORDS.has(value) || /^\d+\/\d+$/.test(value)) continue;
        // Names that only look like utilities (aria-*, data-*, tw-merge groups) are not spacing.
        if (!/^\d/.test(value) && !value.includes('-')) continue;
        unknown.push(`${file.slice(SRC.length + 1)}: ${match[0]}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('uses only radius tokens that exist', () => {
    const unknown: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(?<![\w-])rounded(?:-[trblse]{1,2})?-([a-z][a-z0-9-]*)(?![\w-])/g)) {
        if (!radii.has(match[1]!)) unknown.push(`${file.slice(SRC.length + 1)}: ${match[0]}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('has no hex colours in components', () => {
    const offenders = files
      .filter((file) => /#[0-9a-fA-F]{6}\b/.test(readFileSync(file, 'utf8')))
      .map((file) => file.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});
