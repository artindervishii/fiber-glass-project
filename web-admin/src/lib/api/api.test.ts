import { ApiError } from './errors';
import { clampPage, fromSortParam, pageParams, pageRange, pageWindow } from './pagination';
import { createQueryClient, shouldRetry } from './query';

describe('ApiError', () => {
  it('maps problem answers by status and code', () => {
    const invalid = ApiError.fromProblem(401, {
      code: 'AUTH_INVALID_CREDENTIALS',
      remainingAttempts: 2,
      reference: 'r',
    });
    expect(invalid).toMatchObject({
      kind: 'http',
      status: 401,
      code: 'AUTH_INVALID_CREDENTIALS',
      remainingAttempts: 2,
    });
    expect(invalid.isSessionEnded).toBe(true);
    expect(ApiError.fromProblem(503, { code: 'INTERNAL_ERROR' }).kind).toBe('server');
    expect(ApiError.fromProblem(400, '<html>')).toMatchObject({ kind: 'server', code: undefined });
    expect(ApiError.fromProblem(400, { code: 'VALIDATION_FAILED', fieldErrors: 'nope' }).fieldErrors).toEqual(
      [],
    );
  });

  it('maps thrown failures to network or timeout', () => {
    expect(ApiError.fromThrown(new TypeError('Failed to fetch')).kind).toBe('network');
    expect(ApiError.fromThrown(new DOMException('slow', 'TimeoutError')).kind).toBe('timeout');
    const existing = new ApiError({ kind: 'http', status: 409, code: 'CONFLICT' });
    expect(ApiError.fromThrown(existing)).toBe(existing);
    expect(ApiError.fromThrown(new TypeError('x')).isConnectivity).toBe(true);
  });
});

describe('query retries', () => {
  it('retry only what may pass on a second try, at most twice', () => {
    expect(shouldRetry(0, new ApiError({ kind: 'network' }))).toBe(true);
    expect(shouldRetry(0, ApiError.fromProblem(503, {}))).toBe(true);
    expect(shouldRetry(0, ApiError.fromProblem(429, { code: 'RATE_LIMITED' }))).toBe(true);
    expect(shouldRetry(2, ApiError.fromProblem(503, {}))).toBe(false);
    expect(shouldRetry(0, ApiError.fromProblem(403, { code: 'FORBIDDEN' }))).toBe(false);
    expect(shouldRetry(0, ApiError.fromProblem(409, { code: 'CONFLICT' }))).toBe(false);
    expect(shouldRetry(0, new Error('bug'))).toBe(false);
  });

  it('send ended sessions and restricted accounts to their pages', async () => {
    const handlers = {
      onSessionEnded: vi.fn(),
      onPasswordChangeRequired: vi.fn(),
      onMfaSetupRequired: vi.fn(),
    };
    const client = createQueryClient(handlers);
    const fail = (error: ApiError) =>
      client.fetchQuery({
        queryKey: [error.code ?? error.status],
        queryFn: () => Promise.reject(error),
        retry: false,
      });
    await expect(fail(ApiError.fromProblem(401, { code: 'AUTH_TOKEN_INVALID' }))).rejects.toBeInstanceOf(
      ApiError,
    );
    await expect(
      fail(ApiError.fromProblem(403, { code: 'AUTH_PASSWORD_CHANGE_REQUIRED' })),
    ).rejects.toThrow();
    await expect(fail(ApiError.fromProblem(403, { code: 'AUTH_MFA_SETUP_REQUIRED' }))).rejects.toThrow();
    await expect(fail(ApiError.fromProblem(403, { code: 'FORBIDDEN' }))).rejects.toThrow();
    expect(handlers.onSessionEnded).toHaveBeenCalledTimes(1);
    expect(handlers.onPasswordChangeRequired).toHaveBeenCalledTimes(1);
    expect(handlers.onMfaSetupRequired).toHaveBeenCalledTimes(1);
  });
});

describe('pagination', () => {
  it('builds list parameters and reads sort parameters back', () => {
    expect(pageParams({ page: 2, size: 20, sort: { field: 'lastName', direction: 'desc' } })).toEqual({
      page: 2,
      size: 20,
      sort: ['lastName,desc'],
    });
    expect(pageParams({ page: 0, size: 50 })).toEqual({ page: 0, size: 50 });
    expect(fromSortParam('lastName,desc', ['lastName'])).toEqual({ field: 'lastName', direction: 'desc' });
    expect(fromSortParam('salary,asc', ['lastName'])).toBeUndefined();
  });

  it('describes the range shown and keeps the page inside the list', () => {
    expect(pageRange({ page: 1, size: 20, totalItems: 57 })).toEqual({ from: 21, to: 40, total: 57 });
    expect(pageRange({ page: 2, size: 20, totalItems: 57 })).toEqual({ from: 41, to: 57, total: 57 });
    expect(pageRange({ page: 0, size: 20, totalItems: 0 })).toEqual({ from: 0, to: 0, total: 0 });
    expect(clampPage(5, 3)).toBe(2);
    expect(clampPage(3, 0)).toBe(0);
  });

  it('shows every page button when they fit, otherwise the edges with gaps', () => {
    expect(pageWindow(0, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(0, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
    expect(pageWindow(9, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
    expect(pageWindow(19, 20)).toEqual([1, 'gap', 16, 17, 18, 19, 20]);
  });
});
