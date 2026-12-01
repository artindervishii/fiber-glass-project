import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet } from 'react-native';

import { palettes } from '@/theme';

import { TabBar } from '../TabBar';
import { renderWithProviders } from './renderWithProviders';

function props(activeIndex: number): BottomTabBarProps {
  const routes = ['index', 'hours', 'leave', 'profile'].map((name) => ({ key: `${name}-key`, name }));
  return {
    state: { index: activeIndex, routes },
    descriptors: Object.fromEntries(routes.map((r) => [r.key, { options: {} }])),
    emitter: { emit: jest.fn(() => ({ defaultPrevented: false })) },
    navigateToTab: jest.fn(),
  } as unknown as BottomTabBarProps;
}

describe('TabBar', () => {
  it('draws the active pill as its own rounded view on the focused tab only', async () => {
    const view = await renderWithProviders(<TabBar {...props(1)} />);
    const pill = StyleSheet.flatten(view.getByTestId('tab-hours-pill').props.style);
    expect(pill).toMatchObject({ borderRadius: 10, width: 60, height: 32 });
    expect(pill.backgroundColor).toBe(palettes.light.navigationActivePill);
    expect(view.queryByTestId('tab-index-pill')).toBeNull();
    expect(view.queryByTestId('tab-leave-pill')).toBeNull();
    expect(view.queryByTestId('tab-profile-pill')).toBeNull();
  });

  it('puts the pill on whichever tab is active', async () => {
    const view = await renderWithProviders(<TabBar {...props(2)} />);
    expect(view.getByTestId('tab-leave-pill')).toBeTruthy();
    expect(view.queryByTestId('tab-hours-pill')).toBeNull();
  });
});
