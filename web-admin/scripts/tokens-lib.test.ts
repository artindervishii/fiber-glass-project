// @ts-expect-error plain ESM helper without type declarations
import { kebab, readDesign, renderCss, renderTs } from './tokens-lib.mjs';

const adminTokens = {
  source: { documentRevision: 1 },
  color: {
    light: {
      'Text/Primary': '#0b1426',
      'Brand/Navy': '#0B1426',
      'Admin/Border/Default': '#E1E6EE',
      'Admin/Text/Primary': '#0B1426',
    },
    dark: {
      'Text/Primary': '#F1F5F9',
      'Brand/Navy': '#0B1426',
      'Admin/Border/Default': '#243049',
      'Admin/Text/Primary': '#F1F5F9',
    },
  },
  colorGroups: {
    shared: { names: ['Text/Primary', 'Brand/Navy'] },
    admin: { webOnly: ['Admin/Border/Default'], mirrorsShared: { 'Admin/Text/Primary': ['Text/Primary'] } },
  },
  layout: {
    spacing: { scale: [4, 8], note: 'x' },
    radius: { 'Radius/Card': 8, 'Radius/Full': 'avatars', note: 'x' },
    sizes: { 'Size/Top Bar': 56, note: 'x' },
    breakpoints: { desktopLarge: 1440, desktop: 1280, tablet: 768, mobile: 390 },
  },
  elevation: {
    card: { layers: [{ x: 0, y: 1, blur: 2, color: '#0B1426', opacity: 0.05 }] },
    focusRing: { layers: [{ spread: 2, color: '#FFFFFF' }] },
    observedShadows: { ignored: 1 },
  },
};
const textStyles = {
  styles: {
    'FGA/Body/Default': {
      fontFamily: 'Inter',
      fontWeight: 400,
      fontSize: 13,
      lineHeight: 20,
      letterSpacing: 0,
    },
    'FGA/Overline': {
      fontFamily: 'Inter',
      fontWeight: 600,
      fontSize: 11,
      lineHeight: 16,
      letterSpacing: 0.66,
    },
  },
};

describe('design token generator', () => {
  it('names tokens after the design, prefixes included', () => {
    expect(kebab('Admin/Sidebar/Item Active')).toBe('admin-sidebar-item-active');
    expect(kebab('Text/On Brand')).toBe('text-on-brand');
    expect(kebab('FGA/Display/KPI')).toBe('fga-display-kpi');
  });

  it('keeps shared and web-only colours and skips Admin/ mirrors of shared ones', () => {
    const design = readDesign(adminTokens, textStyles);
    expect(design.colors.map((c: { slug: string }) => c.slug)).toEqual([
      'admin-border-default',
      'brand-navy',
      'text-primary',
    ]);
    const css = renderCss(design, 'test');
    expect(css).toContain('--fg-color-text-primary: #0B1426;');
    expect(css).toMatch(/:root\.dark \{[^}]*--fg-color-text-primary: #F1F5F9;/);
    expect(css).not.toContain('admin-text-primary');
  });

  it('reads named sizes, radii and breakpoints, and the drawn off-scale sizes', () => {
    const css = renderCss(readDesign(adminTokens, textStyles), 'test');
    expect(css).toContain('--spacing-4: 4px;');
    expect(css).toContain('--spacing-10: 10px;');
    expect(css).toContain('--spacing-18: 18px;');
    expect(css).toContain('--spacing-top-bar: 56px;');
    expect(css).toContain('--radius-card: 8px;');
    expect(css).not.toContain('--radius-full: avatars');
    expect(css).toContain('--breakpoint-wide: 1440px;');
    expect(css).not.toContain('390px');
  });

  it('builds shadows from theme-stable colour variables', () => {
    const css = renderCss(readDesign(adminTokens, textStyles), 'test');
    expect(css).toContain(
      '--shadow-card: 0 1px 2px color-mix(in srgb, var(--fg-color-brand-navy) 5%, transparent);',
    );
    expect(css).toContain('--shadow-focus-ring: 0 0 0 2px rgba(255, 255, 255, 1);');
    expect(css).not.toContain('observed');
  });

  it('turns text styles into utilities, with Overline in caps', () => {
    const design = readDesign(adminTokens, textStyles);
    const css = renderCss(design, 'test');
    expect(css).toMatch(/@utility fga-body-default \{[^}]*font-size: 13px;[^}]*line-height: 20px;/);
    expect(css).toMatch(/@utility fga-overline \{[^}]*text-transform: uppercase;/);
    expect(renderTs(design, 'test')).toContain("'FGA/Body/Default': 'fga-body-default',");
  });

  it('rejects colours without a dark value and unknown fonts', () => {
    const broken = structuredClone(adminTokens);
    delete (broken.color.dark as Record<string, string>)['Brand/Navy'];
    expect(() => readDesign(broken, textStyles)).toThrow(/dark value/);
    expect(() =>
      readDesign(adminTokens, {
        styles: { 'FGA/X': { ...textStyles.styles['FGA/Body/Default'], fontFamily: 'Comic' } },
      }),
    ).toThrow(/Comic/);
  });
});
