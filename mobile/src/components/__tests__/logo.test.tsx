import { screen } from '@testing-library/react-native';
import { processColor } from 'react-native';

import { palettes } from '@/theme';

import { Logo } from '../Logo';

import { renderWithProviders } from './renderWithProviders';

/** The fills of the mark's dots: the centre, then the six fibres. */
function dotFills(): unknown[] {
  return screen.container
    .queryAll((node) => node.type === 'RNSVGCircle')
    .map((node) => (node.props as { fill?: { payload?: unknown } }).fill?.payload)
    .filter((payload) => payload !== undefined);
}

it.each([
  ['onLight', 'light'],
  ['onBrand', 'dark'],
] as const)('keeps one fibre safety orange on the %s logo (%s theme)', async (variant, scheme) => {
  await renderWithProviders(<Logo variant={variant} />, { scheme });
  const p = palettes[scheme];
  const ink = variant === 'onBrand' ? p.textOnBrand : p.brandNavy;

  const fibres = dotFills().slice(1);
  expect(fibres).toHaveLength(6);
  expect(fibres.filter((fill) => fill === processColor(p.brandSafetyOrange))).toHaveLength(1);
  expect(fibres.filter((fill) => fill === processColor(ink))).toHaveLength(5);
});
