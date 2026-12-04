import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { palettes } from '@/theme';

import { AppButton } from '../AppButton';
import { BottomSheet } from '../BottomSheet';
import { ChoiceChip } from '../ChoiceChip';
import { ConfirmDialog } from '../ConfirmDialog';
import { ScreenHeader } from '../Headers';
import { Text } from '../Text';
import { TextField } from '../TextField';
import { showToast, ToastHost, useToastStore } from '../Toast';
import { renderWithProviders } from './renderWithProviders';

function flatten(style: unknown) {
  return StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]) ?? {};
}

describe('AppButton', () => {
  it('blocks a second tap while an async handler runs', async () => {
    let resolve: () => void = () => undefined;
    const onPress = jest.fn(() => new Promise<void>((r) => (resolve = r)));
    await renderWithProviders(<AppButton label="Sign in" onPress={onPress} />);

    const button = screen.getByRole('button', { name: 'Sign in' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);

    await act(async () => resolve());
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('ignores taps and shows the loading label while loading', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <AppButton label="Sign in" loadingLabel="Signing in…" loading onPress={onPress} />,
    );

    const button = screen.getByRole('button', { name: 'Signing in…' });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('does not fire when disabled', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<AppButton label="Submit Request" disabled onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Submit Request' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('lets a text-only label wrap instead of cutting it; filled buttons keep one line and their height', async () => {
    await renderWithProviders(
      <>
        <AppButton label="Aus Versehen gestartet? Rückgängig" variant="destructive-text" />
        <AppButton label="Verstanden" />
      </>,
    );
    const undo = screen.getByText('Aus Versehen gestartet? Rückgängig');
    expect(undo.props.numberOfLines).toBe(2);
    expect(flatten(undo.parent?.props.style)).toMatchObject({ minHeight: 48 });
    expect(flatten(undo.parent?.props.style).height).toBeUndefined();

    const primary = screen.getByText('Verstanden');
    expect(primary.props.numberOfLines).toBe(1);
    expect(flatten(primary.parent?.props.style)).toMatchObject({ height: 48 });
  });
});

describe('TextField', () => {
  it('shows the error message and the danger border', async () => {
    await renderWithProviders(
      <TextField
        label="Employee ID or email"
        value="FG-20"
        error="Enter your full employee ID, like FG-2041."
      />,
    );
    expect(screen.getByText('Enter your full employee ID, like FG-2041.')).toBeTruthy();
    const input = screen.getByLabelText('Employee ID or email');
    const field = input.parent;
    expect(field).toBeTruthy();
    expect(flatten(field?.props.style)).toMatchObject({
      borderColor: palettes.light.statusDanger,
      borderWidth: 2,
    });
  });

  it('toggles password visibility', async () => {
    await renderWithProviders(<TextField label="Password" secure value="secret" />);
    const input = screen.getByLabelText('Password');
    expect(input.props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeTruthy();
  });

  it('is not editable when read-only', async () => {
    await renderWithProviders(<TextField label="Recorded start" value="07:05" readOnly />);
    expect(screen.getByLabelText('Recorded start').props.editable).toBe(false);
  });
});

describe('ChoiceChip', () => {
  function Choices() {
    const [value, setValue] = useState('annual');
    return (
      <>
        <ChoiceChip label="Annual leave" selected={value === 'annual'} onPress={() => setValue('annual')} />
        <ChoiceChip label="Sick leave" selected={value === 'sick'} onPress={() => setValue('sick')} />
      </>
    );
  }

  it('selects one option with a single tap', async () => {
    await renderWithProviders(<Choices />);
    expect(screen.getByRole('radio', { name: 'Annual leave' }).props.accessibilityState.selected).toBe(true);

    await fireEvent.press(screen.getByRole('radio', { name: 'Sick leave' }));

    expect(screen.getByRole('radio', { name: 'Sick leave' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('radio', { name: 'Annual leave' }).props.accessibilityState.selected).toBe(false);
  });
});

describe('BottomSheet', () => {
  it('closes from the scrim when dismissible', async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <BottomSheet visible onClose={onClose} title="Stop work for today?">
        <Text>Body</Text>
      </BottomSheet>,
    );
    expect(screen.getByText('Stop work for today?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cannot be dismissed from the scrim when not dismissible', async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <BottomSheet visible dismissible={false} onClose={onClose} title="Still working?">
        <Text>Body</Text>
      </BottomSheet>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders nothing while hidden', async () => {
    await renderWithProviders(
      <BottomSheet visible={false} onClose={jest.fn()} title="Hidden sheet">
        <Text>Body</Text>
      </BottomSheet>,
    );
    expect(screen.queryByText('Hidden sheet')).toBeNull();
  });
});

describe('ConfirmDialog', () => {
  it('puts the destructive action first and the safe one below', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await renderWithProviders(
      <ConfirmDialog
        visible
        title="Log out?"
        confirmLabel="Log out"
        cancelLabel="Stay signed in"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(buttons.indexOf('Log out')).toBeLessThan(buttons.indexOf('Stay signed in'));
    await fireEvent.press(screen.getByRole('button', { name: 'Stay signed in' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('Toast', () => {
  beforeEach(() => useToastStore.setState({ current: null, queue: [] }));

  it('shows one toast at a time and queues the next', async () => {
    jest.useFakeTimers();
    await renderWithProviders(<ToastHost />);

    await act(async () => {
      showToast({ message: 'Break started at 11:44' });
      showToast({ message: 'Saved on your device', tone: 'saved' });
    });
    expect(screen.getByText('Break started at 11:44')).toBeTruthy();
    expect(screen.queryByText('Saved on your device')).toBeNull();

    await act(async () => useToastStore.getState().dismiss(useToastStore.getState().current?.id ?? -1));
    expect(screen.getByText('Saved on your device')).toBeTruthy();
    jest.useRealTimers();
  });
});

describe('ScreenHeader', () => {
  function layout(width: number) {
    return { nativeEvent: { layout: { x: 0, y: 0, width, height: 24 } } };
  }

  async function renderHeader() {
    await renderWithProviders(
      <ScreenHeader title="Benachrichtigungen" onBack={jest.fn()} action={<Text>Alle gelesen</Text>} />,
    );
  }

  it('keeps the title beside the action while it fits on one line', async () => {
    await renderHeader();
    await fireEvent(screen.getByTestId('screen-header-slot'), 'layout', layout(180));
    await fireEvent(
      screen.getByTestId('screen-header-measure', { includeHiddenElements: true }),
      'layout',
      layout(180),
    );
    expect(screen.queryByTestId('screen-header-stacked')).toBeNull();
    expect(screen.getByRole('header', { name: 'Benachrichtigungen' })).toBeTruthy();
  });

  it('moves a title that does not fit beside the action to its own line, whole', async () => {
    await renderHeader();
    await fireEvent(screen.getByTestId('screen-header-slot'), 'layout', layout(140));
    await fireEvent(
      screen.getByTestId('screen-header-measure', { includeHiddenElements: true }),
      'layout',
      layout(236),
    );
    const stacked = screen.getByTestId('screen-header-stacked');
    expect(screen.getByRole('header', { name: 'Benachrichtigungen' })).toBeTruthy();
    expect(stacked).toContainElement(screen.getByTestId('screen-header-title'));
    expect(screen.getByText('Alle gelesen')).toBeTruthy();
  });

  it('lets a long title wrap instead of cutting it off', async () => {
    await renderWithProviders(<ScreenHeader title="Korrektur beantragen" onBack={jest.fn()} />);
    expect(screen.getByTestId('screen-header-title').props.numberOfLines).toBe(2);
    expect(screen.queryByTestId('screen-header-measure', { includeHiddenElements: true })).toBeNull();
  });
});
