import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

export interface KeyboardState {
  /** Open or opening. iOS reports it as the keyboard starts to move, Android once it is up. */
  visible: boolean;
  /** Fully up: the keyboard-avoiding layout around it has settled. */
  shown: boolean;
}

const CLOSED: KeyboardState = { visible: false, shown: false };
const OPEN: KeyboardState = { visible: true, shown: true };

/** The software keyboard's state, for layouts that change while it is open. */
export function useKeyboard(): KeyboardState {
  const [state, setState] = useState<KeyboardState>(() => (Keyboard.isVisible() ? OPEN : CLOSED));

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', () => setState(OPEN)),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setState(CLOSED)),
    ];
    if (ios) {
      subscriptions.push(
        Keyboard.addListener('keyboardWillShow', () =>
          setState((current) => (current.visible ? current : { visible: true, shown: false })),
        ),
      );
    }
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return state;
}
