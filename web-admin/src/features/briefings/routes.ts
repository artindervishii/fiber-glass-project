import type { Route } from 'next';

const path = (value: string) => value as Route;
const id = (value: string) => encodeURIComponent(value);

/** The safety briefing pages, for links from the dashboard home and between the pages. */
export const briefingRoutes = {
  list: (filters: { overdue?: boolean } = {}) =>
    path(filters.overdue ? '/safety-briefings?overdue=1' : '/safety-briefings'),
  briefing: (briefingId: string) => path(`/safety-briefings/${id(briefingId)}`),
  edit: (briefingId: string) => path(`/safety-briefings/${id(briefingId)}/edit`),
  create: () => path('/safety-briefings/new'),
} as const;
