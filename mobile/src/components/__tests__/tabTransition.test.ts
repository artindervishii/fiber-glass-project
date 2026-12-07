import { Animated } from 'react-native';

import { motion } from '@/theme';

import { forSubtleShift, TAB_SHIFT_DISTANCE, tabTransition } from '../tabTransition';

type Interpolated = { __getValue(): number };
type SceneStyle = { opacity: Interpolated; transform: { translateX: Interpolated }[] };

function sceneAt(progress: number): { opacity: number; translateX: number } {
  const value = new Animated.Value(progress);
  const { sceneStyle } = forSubtleShift({ current: { progress: value } } as never) as unknown as {
    sceneStyle: SceneStyle;
  };
  return {
    opacity: sceneStyle.opacity.__getValue(),
    translateX: sceneStyle.transform[0]!.translateX.__getValue(),
  };
}

describe('tabTransition', () => {
  it('fades and shifts in the standard 200 ms', () => {
    const transition = tabTransition(false);
    expect(transition.animation).toBe('shift');
    expect(transition.transitionSpec).toMatchObject({
      animation: 'timing',
      config: { duration: motion.standard },
    });
    expect(transition.sceneStyleInterpolator).toBe(forSubtleShift);
  });

  it('only dissolves with reduce motion', () => {
    expect(tabTransition(true)).toEqual({ animation: 'fade' });
  });

  it('shows the active tab in place and moves the others a little to their side while hidden', () => {
    expect(sceneAt(0)).toEqual({ opacity: 1, translateX: 0 });
    expect(sceneAt(1)).toEqual({ opacity: 0, translateX: TAB_SHIFT_DISTANCE });
    expect(sceneAt(-1)).toEqual({ opacity: 0, translateX: -TAB_SHIFT_DISTANCE });
    expect(sceneAt(0.5)).toEqual({ opacity: 0.5, translateX: TAB_SHIFT_DISTANCE / 2 });
  });
});
