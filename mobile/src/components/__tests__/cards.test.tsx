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

describe('HeroCard outline', () => {
  it('outlines the running hero in Border/Focus and the idle one in Border/Default in dark mode', async () => {
    expect(await renderHero('working', 'dark')).toMatchObject({ width: 1, color: palettes.dark.borderFocus });
    expect(await renderHero('idle', 'dark')).toMatchObject({ width: 1, color: palettes.dark.borderDefault });
  });

  it('keeps the outline invisible in light mode and on the orange break hero', async () => {
    const light = await renderHero('working', 'light');
    expect(light.color).toBe(light.fill);
    const onBreak = await renderHero('break', 'dark');
    expect(onBreak.color).toBe(onBreak.fill);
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
