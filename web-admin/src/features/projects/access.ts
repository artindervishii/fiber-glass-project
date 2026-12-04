'use client';

import { useCan } from '@/lib/auth/AccessProvider';

/**
 * Who may open the section, as the backend reads projects: project managers, and accounts that read employees
 * beyond themselves (supervisors, HR, payroll, admins). Only projects.manage changes anything.
 */
export function useMayReadProjects() {
  const can = useCan();
  return can('projects.manage') || can('employees.read', 'TEAM');
}
