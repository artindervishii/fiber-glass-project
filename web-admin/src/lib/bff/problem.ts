import type { components } from '@/api/schema';

export type Problem = components['schemas']['Problem'];
export type ErrorCode = Problem['code'];

/** Short request reference for problems the BFF answers itself (same shape as the backend's). */
export function newReference(): string {
  return crypto.randomUUID().replaceAll('-', '').slice(0, 16);
}

const TITLES: Partial<Record<number, string>> = {
  400: 'The request is invalid.',
  401: 'Authentication required.',
  403: 'Forbidden.',
  404: 'Not found.',
  413: 'Payload too large.',
  502: 'Bad gateway.',
  503: 'Service unavailable.',
};

/** problem+json response produced by the BFF itself. */
export function bffProblem(
  status: number,
  code: ErrorCode,
  extra: { fieldErrors?: Problem['fieldErrors']; reference?: string; remainingAttempts?: number } = {},
): Response {
  const body: Problem = {
    type: `urn:fiberglass-aa:problem:${code.toLowerCase().replaceAll('_', '-')}`,
    title: TITLES[status] ?? 'Error.',
    status,
    code,
    reference: extra.reference ?? newReference(),
    fieldErrors: extra.fieldErrors ?? [],
    ...(extra.remainingAttempts === undefined ? {} : { remainingAttempts: extra.remainingAttempts }),
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/problem+json', 'cache-control': 'no-store' },
  });
}

/** Keeps only the documented problem fields from an upstream answer (drops anything unexpected). */
export function sanitizeProblem(raw: unknown, status: number): Problem {
  const source = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const code = typeof source.code === 'string' ? (source.code as ErrorCode) : 'INTERNAL_ERROR';
  const problem: Problem = {
    type: typeof source.type === 'string' ? source.type : 'about:blank',
    title: typeof source.title === 'string' ? source.title : (TITLES[status] ?? 'Error.'),
    status,
    code,
    reference: typeof source.reference === 'string' ? source.reference : newReference(),
    fieldErrors: Array.isArray(source.fieldErrors)
      ? (source.fieldErrors as Problem['fieldErrors']).filter(
          (f) => typeof f?.field === 'string' && typeof f?.code === 'string',
        )
      : [],
  };
  if (typeof source.remainingAttempts === 'number') problem.remainingAttempts = source.remainingAttempts;
  return problem;
}

/** Parses a JSON (or problem+json) body; undefined when the body is empty or not JSON. */
export async function readJsonBody(response: {
  headers: Headers;
  text(): Promise<string>;
}): Promise<unknown> {
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('json')) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
