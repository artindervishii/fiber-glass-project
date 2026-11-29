/**
 * Stand-in for `schema.d.ts` until the orchestrator generates it from the backend's OpenAPI file
 * (`npm run api:types`). tsconfig maps `@/api/schema` to `schema.d.ts` first and only falls back to this
 * file while that one does not exist, so the generated types win automatically.
 *
 * It covers only the contract fixed in CLAUDE.md ("Auth contract") in openapi-typescript's output shape.
 * Delete it once `schema.d.ts` is on main.
 */

type Json = 'application/json';

interface Problem {
  type?: string;
  title?: string;
  status?: number;
  code?: string;
  detail?: string;
  reference?: string;
  fieldErrors?: { field: string; code: string }[];
}

type ErrorResponses = {
  [status in 400 | 401 | 403 | 423 | 429]: {
    headers: { [name: string]: unknown };
    content: { 'application/problem+json': Problem };
  };
};

export interface components {
  schemas: {
    LoginRequest: { login: string; password: string; deviceId: string; deviceName: string };
    RefreshRequest: { refreshToken: string; deviceId: string };
    LogoutRequest: { refreshToken: string };
    ChangePasswordRequest: { currentPassword: string; newPassword: string };
    AuthUser: { id: string; employeeId: string; displayName: string; language: string };
    AuthResponse: {
      accessToken: string;
      /** Format: date-time */
      accessTokenExpiresAt: string;
      refreshToken: string;
      /** Format: date-time */
      refreshTokenExpiresAt: string;
      mustChangePassword: boolean;
      user: components['schemas']['AuthUser'];
    };
    ProblemDetail: Problem;
  };
}

interface JsonBody<T> {
  content: { [K in Json]: T };
}

interface Ok<T> {
  headers: { [name: string]: unknown };
  content: { [K in Json]: T };
}

interface NoContent {
  headers: { [name: string]: unknown };
  content?: never;
}

type PostOnly<Op> = {
  parameters: { query?: never; header?: never; path?: never; cookie?: never };
  get?: never;
  put?: never;
  post: Op;
  delete?: never;
  options?: never;
  head?: never;
  patch?: never;
  trace?: never;
};

export interface paths {
  '/api/v1/auth/login': PostOnly<{
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    requestBody: JsonBody<components['schemas']['LoginRequest']>;
    responses: { 200: Ok<components['schemas']['AuthResponse']> } & ErrorResponses;
  }>;
  '/api/v1/auth/refresh': PostOnly<{
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    requestBody: JsonBody<components['schemas']['RefreshRequest']>;
    responses: { 200: Ok<components['schemas']['AuthResponse']> } & ErrorResponses;
  }>;
  '/api/v1/auth/logout': PostOnly<{
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    requestBody: JsonBody<components['schemas']['LogoutRequest']>;
    responses: { 204: NoContent } & ErrorResponses;
  }>;
  '/api/v1/auth/password': PostOnly<{
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    requestBody: JsonBody<components['schemas']['ChangePasswordRequest']>;
    responses: { 204: NoContent } & ErrorResponses;
  }>;
}

export type operations = Record<string, never>;
