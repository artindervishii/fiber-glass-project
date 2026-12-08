import { act, renderHook, screen, within } from '@testing-library/react-native';
import { DeviceEventEmitter, Platform } from 'react-native';

import { AppButton } from '../AppButton';
import { BottomSheet } from '../BottomSheet';
import { Text } from '../Text';
import { revealOffset } from '../useKeepFocusedInView';
import { useKeyboard } from '../useKeyboard';
import { renderWithProviders } from './renderWithProviders';

const keyboardFrame = { endCoordinates: { screenX: 0, screenY: 341, width: 360, height: 299 } };

async function keyboardEvent(name: string) {
  await act(async () => {
    DeviceEventEmitter.emit(name, keyboardFrame);
  });
}

describe('revealOffset', () => {
  // A 640 dp phone with the keyboard open: 341 dp of scroll view, 24 dp of it under the status bar.
  const base = { viewport: 341, topInset: 24, margin: 8 };

  it('leaves the scroll position alone when the field and the buttons are already in view', () => {
    expect(revealOffset({ ...base, offset: 100, fieldTop: 140, endBottom: 400 })).toBe(100);
  });

  it('scrolls just far enough to bring the buttons above the keyboard', () => {
    // The end at 600 has to sit 8 dp above the keyboard's edge at 341.
    expect(revealOffset({ ...base, offset: 0, fieldTop: 300, endBottom: 600 })).toBe(600 + 8 - 341);
  });

  it('scrolls back up to a field hidden under the status bar', () => {
    expect(revealOffset({ ...base, offset: 300, fieldTop: 250, endBottom: 450 })).toBe(250 - 8 - 24);
  });

  it('keeps the focused field in view when the block is taller than the space', () => {
    expect(revealOffset({ ...base, offset: 0, fieldTop: 300, endBottom: 900 })).toBe(300 - 8 - 24);
  });

  it('never scrolls above the top', () => {
    expect(revealOffset({ ...base, offset: 0, fieldTop: 10, endBottom: 200 })).toBe(0);
  });
});

describe('useKeyboard', () => {
  afterEach(() => jest.restoreAllMocks());

  it('on iOS reports the keyboard as open when it starts to move and as shown once it is up', async () => {
    const { result } = await renderHook(() => useKeyboard());
    expect(result.current).toEqual({ visible: false, shown: false });

    await keyboardEvent('keyboardWillShow');
    expect(result.current).toEqual({ visible: true, shown: false });
    await keyboardEvent('keyboardDidShow');
    expect(result.current).toEqual({ visible: true, shown: true });
    await keyboardEvent('keyboardWillHide');
    expect(result.current).toEqual({ visible: false, shown: false });
  });

  it('on Android follows the events sent once the keyboard has moved', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { result } = await renderHook(() => useKeyboard());

    await keyboardEvent('keyboardDidShow');
    expect(result.current).toEqual({ visible: true, shown: true });
    await keyboardEvent('keyboardDidHide');
    expect(result.current).toEqual({ visible: false, shown: false });
  });
});

describe('BottomSheet with fields', () => {
  it('scrolls its title, content and buttons together so they fit above the keyboard', async () => {
    await renderWithProviders(
      <BottomSheet
        visible
        onClose={jest.fn()}
        title="Reset your password"
        scrollable
        footer={<AppButton label="Send link" onPress={jest.fn()} />}
        testID="sheet"
      >
        <Text>Employee ID or email</Text>
      </BottomSheet>,
    );

    const scroll = within(screen.getByTestId('sheet-scroll'));
    expect(scroll.getByText('Reset your password')).toBeTruthy();
    expect(scroll.getByText('Employee ID or email')).toBeTruthy();
    expect(scroll.getByRole('button', { name: 'Send link' })).toBeTruthy();
  });
});
