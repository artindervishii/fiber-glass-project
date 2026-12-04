import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@/lib/api/errors';
import { messages, renderWithProviders } from '@/test/render';
import { Avatar, initials } from '../data/Avatar';
import { Counter } from '../data/Counter';
import { Banner } from './Banner';
import { ConnectionBanner } from './ConnectionBanner';
import { EmptyState, ErrorState, NoResults } from './States';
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

describe('NoResults', () => {
  it('quotes the search and clears search and filters', async () => {
    const onClear = vi.fn();
    renderWithProviders(
      <NoResults query="krasnici" onClear={onClear} action={<button type="button">Search all 55</button>} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Nothing matches “krasnici”');
    expect(screen.getByText('No entries match these filters.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(onClear).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Search all 55' })).toBeInTheDocument();
  });

  it('offers to clear the filters when nothing was searched', () => {
    renderWithProviders(<NoResults title="No entries match these filters" onClear={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});

describe('ConnectionBanner', () => {
  function renderBanner() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWithProviders(
      <QueryClientProvider client={client}>
        <ConnectionBanner />
      </QueryClientProvider>,
    );
    return client;
  }

  function fail(client: QueryClient, key: string, error: unknown) {
    return act(() =>
      client
        .fetchQuery({
          queryKey: [key],
          queryFn: () => {
            throw error;
          },
        })
        .catch(() => undefined),
    );
  }

  afterEach(() => vi.useRealTimers());

  it('names the last successful update while the backend cannot be reached, until a request gets through', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-27T09:36:00Z'));
    const client = renderBanner();
    await act(() => client.fetchQuery({ queryKey: ['week'], queryFn: () => 'loaded' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    vi.setSystemTime(new Date('2026-11-27T09:42:18Z'));
    await fail(client, 'timesheets', new ApiError({ kind: 'server', status: 503 }));
    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent('Connection problem');
    expect(banner).toHaveTextContent('Last successful update at 10:36.');

    await act(() => client.fetchQuery({ queryKey: ['other'], queryFn: () => 'loaded' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stays away for refusals, which are not connection problems', async () => {
    const client = renderBanner();
    await fail(client, 'audit', ApiError.fromProblem(403, { code: 'FORBIDDEN' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await fail(client, 'audit-2', new TypeError('Failed to fetch'));
    expect(screen.getByRole('alert')).toHaveTextContent('The server could not be reached.');
  });

  it('loads the page data again', async () => {
    const client = renderBanner();
    const queryFn = vi
      .fn()
      .mockRejectedValueOnce(new ApiError({ kind: 'timeout' }))
      .mockResolvedValue('loaded');
    const observer = new QueryObserver(client, { queryKey: ['week'], queryFn });
    const unsubscribe = observer.subscribe(() => undefined);
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection problem');

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(queryFn).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('renders nothing outside a query client', () => {
    const { container } = renderWithProviders(<ConnectionBanner />);
    expect(container).toBeEmptyDOMElement();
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
