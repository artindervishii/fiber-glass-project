import { ApiError } from '../errors';
import {
  clearMocks,
  defineMocks,
  handleWithMocks,
  json,
  problem,
  registerMocks,
  setMockOffline,
} from '../mocks';

beforeEach(() => {
  clearMocks();
  setMockOffline(false);
  registerMocks(
    defineMocks([
      {
        method: 'POST',
        path: '/api/v1/me/leave-requests/{id}/cancel',
        delayMs: 0,
        handle: ({ params }) => json(200, { id: params.id, status: 'CANCELLED' }),
      },
      {
        method: 'GET',
        path: '/api/v1/me/leave/balance',
        delayMs: 0,
        handle: ({ query }) =>
          query.get('year') === '2027' ? json(200, { year: 2027 }) : problem(404, 'NOT_FOUND'),
      },
    ]),
  );
});

describe('dev mocks', () => {
  it('matches path parameters and returns the handler response', async () => {
    const response = await handleWithMocks(
      new Request('http://mocks.invalid/api/v1/me/leave-requests/abc-123/cancel', { method: 'POST' }),
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ id: 'abc-123', status: 'CANCELLED' });
  });

  it('passes query parameters and can answer with problem+json', async () => {
    const ok = await handleWithMocks(new Request('http://mocks.invalid/api/v1/me/leave/balance?year=2027'));
    expect(await ok?.json()).toEqual({ year: 2027 });
    const missing = await handleWithMocks(
      new Request('http://mocks.invalid/api/v1/me/leave/balance?year=2020'),
    );
    expect(missing?.status).toBe(404);
    expect(((await missing?.json()) as { code: string }).code).toBe('NOT_FOUND');
  });

  it('lets unmatched requests through to the real backend', async () => {
    expect(await handleWithMocks(new Request('http://mocks.invalid/api/v1/me'))).toBeNull();
    expect(
      await handleWithMocks(new Request('http://mocks.invalid/api/v1/me/leave/balance', { method: 'POST' })),
    ).toBeNull();
  });

  it('simulates no connection', async () => {
    setMockOffline(true);
    await expect(
      handleWithMocks(new Request('http://mocks.invalid/api/v1/me/leave/balance?year=2027')),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
