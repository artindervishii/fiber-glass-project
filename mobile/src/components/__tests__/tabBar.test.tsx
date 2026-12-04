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
  it('marks the focused tab with the ink icon and label, a heavier label and the accent indicator', async () => {
    const view = await renderWithProviders(<TabBar {...props(1)} />);
    const indicator = StyleSheet.flatten(view.getByTestId('tab-hours-indicator').props.style);
    expect(indicator.backgroundColor).toBe(palettes.light.accentDefault);
    expect(view.queryByTestId('tab-index-indicator')).toBeNull();
    expect(view.queryByTestId('tab-leave-indicator')).toBeNull();
    expect(view.queryByTestId('tab-profile-indicator')).toBeNull();
    const active = StyleSheet.flatten(view.getByText('Hours').props.style);
    const idle = StyleSheet.flatten(view.getByText('Leave').props.style);
    expect(active.color).toBe(palettes.light.textPrimary);
    expect(idle.color).toBe(palettes.light.textTertiary);
    expect(active.fontFamily).not.toBe(idle.fontFamily);
    expect(view.getByTestId('tab-hours').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('moves the indicator to whichever tab is active', async () => {
    const view = await renderWithProviders(<TabBar {...props(2)} />);
    expect(view.getByTestId('tab-leave-indicator')).toBeTruthy();
    expect(view.queryByTestId('tab-hours-indicator')).toBeNull();
  });
});
