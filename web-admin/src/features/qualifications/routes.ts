import type { Route } from 'next';
import type { QualificationStatus } from './contract';

const path = (value: string) => value as Route;

/** The qualification pages, for links from the dashboard home, the profile and the matrix. */
export const qualificationRoutes = {
  overview: (filters: { status?: QualificationStatus; type?: string; team?: string } = {}) => {
    const params = new URLSearchParams(
      Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])),
    );
    const search = params.toString();
    return path(search ? `/qualifications?${search}` : '/qualifications');
  },
  matrix: () => path('/qualifications/matrix'),
  types: () => path('/qualifications/types'),
} as const;
