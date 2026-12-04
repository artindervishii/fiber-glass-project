import type { RenderResult } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes } from '@/theme';

import { Card } from '../Card';
import { HeroCard, type HeroState } from '../HeroCard';
import { Text } from '../Text';
import { renderWithProviders } from './renderWithProviders';

async function borderOf(view: RenderResult, testID: string) {
  const style = StyleSheet.flatten(view.getByTestId(testID).props.style);
  await view.unmount();
  return { width: style.borderWidth, color: style.borderColor, fill: style.backgroundColor };
}

async function renderHero(state: HeroState, scheme: 'light' | 'dark') {
  const view = await renderWithProviders(
    <HeroCard state={state} label="Working time" value="04:02:18" testID="hero" />,
    { scheme },
  );
  return borderOf(view, 'hero');
}

describe('HeroCard surface', () => {
  it('sits on the card surface with a 1 px Border/Default in every state and both themes', async () => {
    const states: HeroState[] = ['idle', 'working', 'break', 'completed'];
    for (const scheme of ['light', 'dark'] as const) {
      for (const state of states) {
        expect(await renderHero(state, scheme)).toEqual({
          width: 1,
          color: palettes[scheme].borderDefault,
          fill: palettes[scheme].surfaceDefault,
        });
      }
    }
  });

  it('draws the running timer with tabular numerals so it does not shift while it ticks', async () => {
    const view = await renderWithProviders(
      <HeroCard state="working" label="Working time" value="04:02:18" testID="hero" />,
    );
    const value = StyleSheet.flatten(view.getByTestId('hero-value').props.style);
    expect(value.fontVariant).toEqual(['tabular-nums']);
    expect(value.color).toBe(palettes.light.textPrimary);
  });
});

describe('Card tone', () => {
  const card = (props: { tone?: 'surface' | 'brand'; live?: boolean }) => (
    <Card {...props} testID="card">
      <Text>Annual leave 2026</Text>
    </Card>
  );

  it('draws the brand card on Surface/Brand with the dark outline from the tokens', async () => {
    expect(
      await borderOf(await renderWithProviders(card({ tone: 'brand' }), { scheme: 'dark' }), 'card'),
    ).toEqual({
      width: 1,
      color: palettes.dark.borderDefault,
      fill: palettes.dark.surfaceBrand,
    });
    expect(
      (
        await borderOf(
          await renderWithProviders(card({ tone: 'brand', live: true }), { scheme: 'dark' }),
          'card',
        )
      ).color,
    ).toBe(palettes.dark.borderFocus);
  });

  it('hides the brand outline in light mode and leaves the surface card unchanged', async () => {
    expect((await borderOf(await renderWithProviders(card({ tone: 'brand' })), 'card')).color).toBe(
      palettes.light.surfaceBrand,
    );
    expect(await borderOf(await renderWithProviders(card({}), { scheme: 'dark' }), 'card')).toEqual({
      width: 1,
      color: palettes.dark.borderDefault,
      fill: palettes.dark.surfaceDefault,
    });
  });
});
