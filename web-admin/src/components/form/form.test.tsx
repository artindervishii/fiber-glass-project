import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderWithProviders } from '@/test/render';
import { Button } from '../button/Button';
import { Checkbox, RadioGroup, Switch } from './Choice';
import { Field } from './Field';
import { AddFilterChip, FilterChip, FilterChipClear } from './FilterChip';
import { Input, PasswordInput, SearchInput } from './Input';
import { SegmentedControl } from './SegmentedControl';
import { Select } from './Select';
import { Textarea } from './Textarea';

describe('Button', () => {
  it('blocks clicks and reports busy while loading', async () => {
    const onClick = vi.fn();
    renderWithProviders(
      <Button variant="primary" loading onClick={onClick}>
        Save changes
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save changes' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders its child with button styles when asChild is set', () => {
    renderWithProviders(
      <Button asChild variant="outline">
        <a href="https://example.com/help">Employees</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Employees' });
    expect(link).toHaveClass('rounded-control');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Field', () => {
  it('labels the control and describes it with the hint', () => {
    renderWithProviders(
      <Field label="Contracted weekly hours" hint="Full time is 40 hours">
        <Input defaultValue="40" />
      </Field>,
    );
    const input = screen.getByLabelText('Contracted weekly hours');
    expect(input).toHaveAccessibleDescription('Full time is 40 hours');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('replaces the hint with the error and marks the control invalid', () => {
    renderWithProviders(
      <Field label="Employee ID" hint="Unique in the company" error="This ID is already in use" required>
        <Input defaultValue="FG-2041" />
      </Field>,
    );
    const input = screen.getByLabelText('Employee ID');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('This ID is already in use');
    expect(screen.queryByText('Unique in the company')).not.toBeInTheDocument();
  });

  it('marks optional fields and passes ids to textareas', () => {
    renderWithProviders(
      <Field label="Message to the employee" optional hint="96 of 500 characters">
        <Textarea defaultValue="Please check the time." />
      </Field>,
    );
    expect(screen.getByText('(optional)')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Message to the employee/ })).toHaveAccessibleDescription(
      '96 of 500 characters',
    );
  });
});

describe('PasswordInput', () => {
  it('shows and hides the value', async () => {
    renderWithProviders(
      <Field label="Password">
        <PasswordInput defaultValue="secret" />
      </Field>,
    );
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });
});

describe('SearchInput', () => {
  function Harness() {
    const [value, setValue] = useState('');
    return <SearchInput aria-label="Search name, ID or email" value={value} onValueChange={setValue} />;
  }

  it('offers a clear button once there is text', async () => {
    renderWithProviders(<Harness />);
    const input = screen.getByRole('searchbox', { name: 'Search name, ID or email' });
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    await userEvent.type(input, 'kras');
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input).toHaveValue('');
  });
});

describe('Select', () => {
  it('opens the menu and reports the chosen option', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <Field label="Team">
        <Select
          value="crew-4"
          onValueChange={onValueChange}
          options={[
            { value: 'crew-3', label: 'Crew 3 · Cable blowing' },
            { value: 'crew-4', label: 'Crew 4 · Splicing' },
          ]}
        />
      </Field>,
    );
    const trigger = screen.getByRole('combobox', { name: 'Team' });
    expect(trigger).toHaveTextContent('Crew 4 · Splicing');
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('option', { name: 'Crew 3 · Cable blowing' }));
    expect(onValueChange).toHaveBeenCalledWith('crew-3');
  });
});

describe('selection controls', () => {
  it('toggles a checkbox through its label', async () => {
    const onCheckedChange = vi.fn();
    renderWithProviders(
      <Checkbox checked={false} onCheckedChange={onCheckedChange} label="Remember me on this device" />,
    );
    await userEvent.click(screen.getByText('Remember me on this device'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('shows the mixed state', () => {
    renderWithProviders(
      <Checkbox checked="indeterminate" onCheckedChange={() => {}} aria-label="Select all" />,
    );
    expect(screen.getByRole('checkbox', { name: 'Select all' })).toHaveAttribute('aria-checked', 'mixed');
  });

  it('switches a toggle', async () => {
    const onCheckedChange = vi.fn();
    renderWithProviders(
      <Switch checked={false} onCheckedChange={onCheckedChange} label="Email notifications" />,
    );
    await userEvent.click(screen.getByRole('switch', { name: 'Email notifications' }));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('picks a radio option', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <RadioGroup
        aria-label="Overtime rule"
        value="weekly"
        onValueChange={onValueChange}
        options={[
          { value: 'weekly', label: 'After the weekly target' },
          { value: 'daily', label: 'After the daily target' },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'After the daily target' }));
    expect(onValueChange).toHaveBeenCalledWith('daily');
  });

  it('keeps one segment chosen', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <SegmentedControl
        aria-label="Period"
        value="week"
        onValueChange={onValueChange}
        options={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(onValueChange).toHaveBeenCalledWith('month');
  });
});

describe('filter chips', () => {
  it('shows the value of an active filter and clears it', async () => {
    const onClear = vi.fn();
    renderWithProviders(
      <>
        <FilterChip label="Team" value="Crew 4" />
        <FilterChipClear label="Team" onClear={onClear} />
        <FilterChip label="Status" />
        <AddFilterChip />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Team: Crew 4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Status' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add filter' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter Team' }));
    expect(onClear).toHaveBeenCalled();
  });
});
