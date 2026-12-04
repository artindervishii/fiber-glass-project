import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { palettes } from '@/theme';

import { DateRangeSheet } from '../DateRangeSheet';
import { renderWithProviders } from './renderWithProviders';

const colors = palettes.light;
const FIRST_OF_DECEMBER = new Date(2026, 11, 1);
const FIRST_OF_JANUARY = new Date(2027, 0, 1);

function dayColor(day: string): unknown {
  const style = screen.getByText(day).props.style as Parameters<typeof StyleSheet.flatten>[0];
  return StyleSheet.flatten(style)?.color;
}

function sheet(props: Partial<Parameters<typeof DateRangeSheet>[0]> = {}) {
  return (
    <DateRangeSheet
      visible
      onClose={jest.fn()}
      onApply={jest.fn()}
      from={new Date(2026, 11, 14)}
      to={new Date(2026, 11, 18)}
      {...props}
    />
  );
}

/** Opens the sheet on a button press, like a screen's date field does. */
function Opener({ onMonthChange }: { onMonthChange: (month: Date) => void }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setVisible(true)}>
        <Text>Open dates</Text>
      </Pressable>
      {sheet({ visible, onMonthChange })}
    </>
  );
}

describe('DateRangeSheet off days', () => {
  it('draws weekends and public holidays muted, as drawn (leave/date-picker)', async () => {
    await renderWithProviders(sheet({ offDays: new Set(['2026-12-19', '2026-12-20', '2026-12-25']) }));
    expect(dayColor('19')).toBe(colors.textTertiary);
    expect(dayColor('25')).toBe(colors.textTertiary);
    expect(dayColor('21')).toBe(colors.textPrimary);
    // A selected end keeps its selected look even on a day off.
    expect(dayColor('18')).toBe(colors.actionOnPrimary);
  });

  it('keeps off days tappable, so a range can still start or end on one', async () => {
    const onChange = jest.fn();
    // 14–18 Dec is selected, so the next tap starts a new range.
    await renderWithProviders(sheet({ offDays: new Set(['2026-12-19']), onChange }));
    await fireEvent.press(screen.getByText('19'));
    expect(onChange).toHaveBeenCalledWith({ from: new Date(2026, 11, 19), to: null });
  });

  it('draws every day as before without the prop', async () => {
    await renderWithProviders(sheet());
    expect(dayColor('19')).toBe(colors.textPrimary);
    expect(dayColor('25')).toBe(colors.textPrimary);
  });
});

describe('DateRangeSheet month changes', () => {
  it('reports the month on show when it opens and on every step', async () => {
    const onMonthChange = jest.fn();
    await renderWithProviders(<Opener onMonthChange={onMonthChange} />);
    expect(onMonthChange).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Open dates'));
    expect(onMonthChange).toHaveBeenCalledTimes(1);
    expect(onMonthChange).toHaveBeenLastCalledWith(FIRST_OF_DECEMBER);

    await fireEvent.press(screen.getByLabelText('Next month'));
    expect(onMonthChange).toHaveBeenLastCalledWith(FIRST_OF_JANUARY);
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(onMonthChange).toHaveBeenLastCalledWith(FIRST_OF_DECEMBER);
    expect(onMonthChange).toHaveBeenCalledTimes(3);
  });

  it('reports the month when the sheet is open from the start', async () => {
    const onMonthChange = jest.fn();
    await renderWithProviders(sheet({ onMonthChange }));
    expect(onMonthChange).toHaveBeenCalledTimes(1);
    expect(onMonthChange).toHaveBeenCalledWith(FIRST_OF_DECEMBER);
  });
});

describe('DateRangeSheet caption line', () => {
  const HINT = 'Now pick the last day';

  it('keeps the hint line in place while it is hidden, so the days do not move between taps', async () => {
    await renderWithProviders(sheet());
    // 14–18 Dec is complete: the hint is not shown, but its line is still laid out.
    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.getByText(HINT, { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(screen.getByText('21'));
    expect(screen.getByText(HINT)).toBeTruthy();

    await fireEvent.press(screen.getByText('23'));
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('shows the hint over the note while the last day is being picked, in the note’s place', async () => {
    const note = 'Weekends and public holidays are not counted.';
    await renderWithProviders(sheet({ note }));
    expect(screen.getByText(note)).toBeTruthy();

    await fireEvent.press(screen.getByText('21'));
    expect(screen.getByText(HINT)).toBeTruthy();
    expect(screen.queryByText(note)).toBeNull();
    expect(screen.getByText(note, { includeHiddenElements: true })).toBeTruthy();
  });
});
