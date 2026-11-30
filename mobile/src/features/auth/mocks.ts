/**
 * Dev-only auth mocks (EXPO_PUBLIC_API_MOCKS=1). Sign in with employee ID "FG-2041" and password
 * "fiberglass-dev"; "FG-LOCKED" answers AUTH_ACCOUNT_LOCKED and "FG-RESET" requires a password change.
 * Deleted before release.
 */
import { defineMocks, json, noContent, problem } from '@/api/mocks';

const MOCK_PASSWORD = 'fiberglass-dev';
const ACCESS_TTL_SECONDS = 15 * 60;

function base64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function tokens(mustChangePassword: boolean) {
  const now = Math.floor(Date.now() / 1000);
  const accessToken = `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url({
    sub: 'mock-user',
    emp: 'mock-employee',
    roles: ['EMPLOYEE'],
    iat: now,
    exp: now + ACCESS_TTL_SECONDS,
  })}.mock`;
  return {
    accessToken,
    accessTokenExpiresAt: new Date((now + ACCESS_TTL_SECONDS) * 1000).toISOString(),
    refreshToken: `mock-refresh-${now}`,
    refreshTokenExpiresAt: new Date((now + 30 * 86_400) * 1000).toISOString(),
    mustChangePassword,
    user: { id: 'mock-user', employeeId: 'mock-employee', displayName: 'Arben Krasniqi', language: 'en' },
  };
}

let passwordChangeRequired = false;
let attemptsLeft = 5;

export default defineMocks([
  {
    method: 'POST',
    path: '/api/v1/auth/login',
    delayMs: 700,
    handle: ({ body }) => {
      const { login, password } = (body ?? {}) as { login?: string; password?: string };
      const id = (login ?? '').trim().toUpperCase();
      if (id === 'FG-LOCKED') return problem(423, 'AUTH_ACCOUNT_LOCKED');
      if (
        password !== MOCK_PASSWORD ||
        !['FG-2041', 'FG-RESET', 'ARBEN.KRASNIQI@FIBERGLASS-AA.TEST'].includes(id)
      ) {
        attemptsLeft = Math.max(0, attemptsLeft - 1);
        if (attemptsLeft === 0) return problem(423, 'AUTH_ACCOUNT_LOCKED');
        return problem(401, 'AUTH_INVALID_CREDENTIALS', [], { remainingAttempts: attemptsLeft });
      }
      attemptsLeft = 5;
      passwordChangeRequired = id === 'FG-RESET';
      return json(200, tokens(passwordChangeRequired));
    },
  },
  {
    method: 'POST',
    path: '/api/v1/auth/refresh',
    handle: () => json(200, tokens(passwordChangeRequired)),
  },
  { method: 'POST', path: '/api/v1/auth/logout', handle: () => noContent() },
  {
    method: 'POST',
    path: '/api/v1/auth/password',
    delayMs: 600,
    handle: ({ body }) => {
      const { currentPassword } = (body ?? {}) as { currentPassword?: string };
      if (currentPassword !== MOCK_PASSWORD) {
        return problem(400, 'VALIDATION_FAILED', [{ field: 'currentPassword', code: 'INVALID' }]);
      }
      passwordChangeRequired = false;
      return noContent();
    },
  },
]);
