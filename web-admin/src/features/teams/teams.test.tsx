import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api/errors';
import { type Team, useChangeMembership } from './api';

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string) {
  return {
    data: undefined,
    error: { type: 'about:blank', title: code, status, code, reference: 'ref-5', fieldErrors: [] },
    response: new Response(null, { status }),
  };
}

const team = (version: number) => ({ id: 't-4', name: 'Crew 4', version }) as unknown as Team;

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

type Call = [string, { params: { path: { teamId: string; employeeId: string } } }];
const calls = (mock: typeof backend.PUT, method: string) =>
  (mock.mock.calls as Call[]).map(
    ([path, { params }]) => `${method} ${path.split('/').at(-2)} ${params.path.employeeId}`,
  );

beforeEach(() => {
  backend.PUT.mockReset();
  backend.DELETE.mockReset();
});

describe('changing who is in a team', () => {
  it('adds members before making them supervisors and removes supervisors before members', async () => {
    const order: string[] = [];
    let version = 0;
    backend.PUT.mockImplementation((path: string, { params }: Call[1]) => {
      order.push(`add ${path.includes('supervisors') ? 'supervisor' : 'member'} ${params.path.employeeId}`);
      return Promise.resolve(reply(team(++version)));
    });
    backend.DELETE.mockImplementation((path: string, { params }: Call[1]) => {
      order.push(
        `remove ${path.includes('supervisors') ? 'supervisor' : 'member'} ${params.path.employeeId}`,
      );
      return Promise.resolve(reply(team(++version)));
    });
    const { result } = renderHook(() => useChangeMembership('t-4'), { wrapper });

    let outcome: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined;
    await act(async () => {
      outcome = await result.current.mutateAsync({
        addMembers: ['e-new'],
        removeMembers: ['e-old'],
        addSupervisors: ['e-new'],
        removeSupervisors: ['e-old'],
      });
    });

    expect(order).toEqual([
      'add member e-new',
      'remove supervisor e-old',
      'remove member e-old',
      'add supervisor e-new',
    ]);
    expect(outcome).toMatchObject({ done: 4, failed: [] });
    expect(outcome?.team).toMatchObject({ version: 4 });
  });

  it('keeps going after a refused change and reports who it was', async () => {
    backend.PUT.mockImplementation((_path: string, { params }: Call[1]) =>
      Promise.resolve(params.path.employeeId === 'e-2' ? problem(409, 'CONFLICT') : reply(team(1))),
    );
    const { result } = renderHook(() => useChangeMembership('t-4'), { wrapper });

    let outcome: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined;
    await act(async () => {
      outcome = await result.current.mutateAsync({ addMembers: ['e-1', 'e-2', 'e-3'] });
    });

    expect(calls(backend.PUT, 'PUT')).toEqual(['PUT members e-1', 'PUT members e-2', 'PUT members e-3']);
    expect(outcome?.done).toBe(2);
    expect(outcome?.failed.map((failure) => failure.employeeId)).toEqual(['e-2']);
    expect(outcome?.failed[0]?.error).toBeInstanceOf(ApiError);
  });
});
