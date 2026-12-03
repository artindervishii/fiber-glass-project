import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@/lib/api/errors';
import { messages, renderWithProviders } from '@/test/render';
import { Avatar, initials } from '../data/Avatar';
import { Counter } from '../data/Counter';
import { Banner } from './Banner';
import { ErrorState, EmptyState } from './States';
import { STATUS_STYLES, StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('has a label for every drawn status', () => {
    const labels = messages.common.status as Record<string, string>;
    expect(Object.keys(STATUS_STYLES).filter((status) => !labels[status])).toEqual([]);
  });

  it('shows the localized label with an icon or dot, never colour alone', () => {
    const { container } = renderWithProviders(
      <>
        <StatusBadge status="WORKING" />
        <StatusBadge status="MISSING_CLOCK_OUT" />
      </>,
    );
    expect(screen.getByText('Working')).toBeInTheDocument();
    expect(screen.getByText('Missing clock-out')).toBeInTheDocument();
    expect(container.querySelectorAll('svg, span.rounded-full')).toHaveLength(2);
  });
});

describe('Avatar', () => {
  it('uses the first and last initials', () => {
    expect(initials('Arben Krasniqi')).toBe('AK');
    expect(initials('Anna Maria von Berg')).toBe('AB');
    expect(initials('Sabine')).toBe('SA');
    expect(initials('  ')).toBe('');
  });

  it('is hidden from screen readers next to the name', () => {
    const { container } = renderWithProviders(<Avatar name="Markus Vogel" />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    expect(container).toHaveTextContent('MV');
  });
});

describe('Counter', () => {
  it('caps large counts and reads a label when given', () => {
    renderWithProviders(<Counter value={140} label="140 waiting" />);
    expect(screen.getByText('99+')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('140 waiting')).toBeInTheDocument();
  });
});

describe('Banner', () => {
  it('announces danger banners', () => {
    renderWithProviders(
      <Banner tone="danger" title="Connection problem">
        Last successful update at 10:36.
      </Banner>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Connection problem');
  });
});

describe('EmptyState', () => {
  it('shows the sentence and the one action', () => {
    renderWithProviders(
      <EmptyState
        title="No employees match the filters"
        actions={<button type="button">Clear filters</button>}
      >
        Remove a filter or search for another name.
      </EmptyState>,
    );
    expect(screen.getByText('No employees match the filters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('says nothing changed, shows the reference and retries', async () => {
    const onRetry = vi.fn();
    const error = new ApiError({ kind: 'server', status: 503, reference: '7f3a-22c1' });
    renderWithProviders(
      <ErrorState error={error} onRetry={onRetry} title="Timesheets could not be loaded" />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Timesheets could not be loaded');
    expect(screen.getByText(/Nothing was changed/)).toBeInTheDocument();
    expect(screen.getByText(/Error 503 · reference 7f3a-22c1/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('copies the details for support', async () => {
    const user = userEvent.setup();
    const error = new ApiError({ kind: 'http', status: 409, code: 'CONFLICT', reference: 'ab12' });
    renderWithProviders(<ErrorState error={error} />);
    await user.click(screen.getByRole('button', { name: 'Copy details' }));
    await expect(navigator.clipboard.readText()).resolves.toMatch(/^Error 409 · reference ab12 · /);
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('never shows the backend detail', () => {
    const error = ApiError.fromProblem(400, { code: 'VALIDATION_FAILED', detail: 'stack trace here' });
    renderWithProviders(<ErrorState error={error} />);
    expect(screen.queryByText(/stack trace/)).not.toBeInTheDocument();
  });
});
