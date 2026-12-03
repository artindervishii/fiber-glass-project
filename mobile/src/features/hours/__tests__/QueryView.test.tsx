import { Text } from 'react-native';

import { ApiError } from '@/api';
import { renderWithProviders } from '@/components/__tests__/renderWithProviders';

import { QueryView, type QueryViewProps } from '../components/QueryView';

type Query = QueryViewProps<string>['query'];

function query(overrides: Partial<Query>): Query {
  return {
    data: undefined,
    error: null,
    isError: false,
    isFetching: false,
    isPlaceholderData: false,
    refetch: jest.fn(),
    ...overrides,
  } as Query;
}

function view(q: Query) {
  return renderWithProviders(
    <QueryView query={q} loading={<Text>loading</Text>} testID="hours">
      {(data) => <Text>{data}</Text>}
    </QueryView>,
  );
}

const offline = new ApiError({ kind: 'network' });

describe('QueryView', () => {
  it('keeps the previous week on screen while the next one loads', async () => {
    const screen = await view(query({ data: 'KW 48 rows', isPlaceholderData: true, isFetching: true }));
    expect(screen.getByText('KW 48 rows')).toBeTruthy();
  });

  it('shows the error, not the previous week, when loading the next week failed', async () => {
    const screen = await view(
      query({ data: 'KW 48 rows', isPlaceholderData: true, isError: true, error: offline }),
    );
    expect(screen.queryByText('KW 48 rows')).toBeNull();
    expect(screen.getByTestId('hours-error')).toBeTruthy();
  });

  it('keeps showing its own cached data after a failed refetch', async () => {
    const screen = await view(query({ data: 'KW 49 rows', isError: true, error: offline }));
    expect(screen.getByText('KW 49 rows')).toBeTruthy();
  });

  it('shows the loading placeholder before anything arrived', async () => {
    const screen = await view(query({ isFetching: true }));
    expect(screen.getByText('loading')).toBeTruthy();
  });
});
