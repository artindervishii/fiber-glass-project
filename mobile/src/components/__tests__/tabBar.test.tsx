import { fireEvent } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { palettes } from '@/theme';

import { indicatorOffset, TabBar } from '../TabBar';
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

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 56 } } };

/** A tab bar that switches tabs like the navigator does. */
function SwitchingTabBar() {
  const [index, setIndex] = useState(0);
  const current = props(index);
  return (
    <TabBar
      {...current}
      navigateToTab={(key: string) => setIndex(current.state.routes.findIndex((route) => route.key === key))}
    />
  );
}

describe('TabBar', () => {
  it('marks the focused tab with the ink icon and label, a heavier label and the accent indicator', async () => {
    const view = await renderWithProviders(<TabBar {...props(1)} />);
    await fireEvent(view.getByTestId('tab-bar'), 'layout', layout);
    const indicator = StyleSheet.flatten(view.getByTestId('tab-indicator').props.style);
    expect(indicator.backgroundColor).toBe(palettes.light.accentDefault);
    const active = StyleSheet.flatten(view.getByText('Hours').props.style);
    const idle = StyleSheet.flatten(view.getByText('Leave').props.style);
    expect(active.color).toBe(palettes.light.textPrimary);
    expect(idle.color).toBe(palettes.light.textTertiary);
    expect(active.fontFamily).not.toBe(idle.fontFamily);
    expect(view.getByTestId('tab-hours').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('draws one indicator, only once the bar is measured, and keeps it on a tab switch', async () => {
    const view = await renderWithProviders(<SwitchingTabBar />);
    expect(view.queryByTestId('tab-indicator')).toBeNull();
    await fireEvent(view.getByTestId('tab-bar'), 'layout', layout);
    expect(view.getAllByTestId('tab-indicator')).toHaveLength(1);
    await fireEvent.press(view.getByTestId('tab-leave'));
    expect(view.getAllByTestId('tab-indicator')).toHaveLength(1);
    expect(view.getByTestId('tab-leave').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('centres the indicator under the active tab', () => {
    // 400 wide, 8 padding each side: four tabs of 96, the 32-wide indicator 32 in from the tab's edge.
    expect(indicatorOffset(400, 8, 4, 0)).toBe(40);
    expect(indicatorOffset(400, 8, 4, 2)).toBe(232);
    expect(indicatorOffset(400, 8, 4, 3)).toBe(328);
  });
});
