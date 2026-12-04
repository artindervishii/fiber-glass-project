import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render';
import {
  formatDisplayDate,
  matchingPreset,
  monthGrid,
  parseDisplayDate,
  presetRange,
  todayIn,
} from './dates';
import { DatePicker } from './DatePicker';
import { DateRangePicker } from './DateRangePicker';

describe('dates', () => {
  it('builds a Monday-first six-week grid', () => {
    const grid = monthGrid('2026-11-15');
    expect(grid).toHaveLength(6);
    expect(grid[0]![0]).toBe('2026-10-26');
    expect(grid[0]![6]).toBe('2026-11-01');
    expect(grid.flat()).toContain('2026-11-30');
  });

  it('shows and reads European dates', () => {
    expect(formatDisplayDate('2026-11-01')).toBe('01.11.2026');
    expect(parseDisplayDate('27.11.2026')).toBe('2026-11-27');
    expect(parseDisplayDate('1.2.26')).toBe('2026-02-01');
    expect(parseDisplayDate('2026-11-27')).toBe('2026-11-27');
    expect(parseDisplayDate('31.02.2026')).toBeUndefined();
    expect(parseDisplayDate('soon')).toBeUndefined();
  });

  it('takes today from the user time zone, not the browser', () => {
    const lateEvening = new Date('2026-11-29T23:30:00Z');
    expect(todayIn('Europe/Berlin', lateEvening)).toBe('2026-11-30');
    expect(todayIn('America/New_York', lateEvening)).toBe('2026-11-29');
  });

  it('computes presets with weeks starting Monday', () => {
    expect(presetRange('thisWeek', '2026-11-27')).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(presetRange('lastMonth', '2026-01-10')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetRange('thisQuarter', '2026-11-27')).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(matchingPreset({ from: '2026-11-01', to: '2026-11-30' }, '2026-11-27')).toBe('thisMonth');
    expect(matchingPreset({ from: '2026-11-02', to: '2026-11-30' }, '2026-11-27')).toBeUndefined();
  });
});

describe('DatePicker', () => {
  it('picks a day from the grid', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <DatePicker aria-label="Start date" value="2026-11-27" onValueChange={onValueChange} />,
    );
    const trigger = screen.getByRole('button', { name: 'Start date' });
    expect(trigger).toHaveTextContent('27.11.2026');
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('button', { name: /Monday,? 23 November 2026/ }));
    expect(onValueChange).toHaveBeenCalledWith('2026-11-23');
  });

  it('moves by keyboard across months', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <DatePicker aria-label="Start date" value="2026-11-30" onValueChange={onValueChange} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start date' }));
    const day = await screen.findByRole('button', { name: /Monday,? 30 November 2026/ });
    expect(day).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tuesday,? 1 December 2026/ })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('2026-12-01');
  });
});

describe('DateRangePicker', () => {
  it('applies a preset', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <DateRangePicker
        aria-label="Period"
        value={{ from: '2026-11-01', to: '2026-11-30' }}
        onValueChange={onValueChange}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Period' });
    expect(trigger).toHaveTextContent('01.11.2026 – 30.11.2026');
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('button', { name: 'Today' }));
    const [range] = onValueChange.mock.calls[0]!;
    expect(range.from).toBe(range.to);
  });

  it('builds a custom range from two clicks in either order', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <DateRangePicker
        aria-label="Period"
        value={{ from: '2026-11-01', to: '2026-11-30' }}
        onValueChange={onValueChange}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Period' }));
    await userEvent.click(await screen.findByRole('button', { name: /Friday,? 20 November 2026/ }));
    expect(screen.getByText('From 20.11.2026: pick the last day.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Monday,? 9 November 2026/ }));
    expect(onValueChange).toHaveBeenCalledWith({ from: '2026-11-09', to: '2026-11-20' });
  });
});
