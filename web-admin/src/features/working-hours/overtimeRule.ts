import type { components } from '@/api/schema';
import { useAccess } from '@/lib/auth/AccessProvider';

export type OvertimeRule = components['schemas']['AccessPolicies']['overtimeRule'];

/**
 * The company's overtime rule as `/me/access` reports it, for the `rule` argument of overtime texts. Without
 * policies in the answer it is `NONE`, which the texts' `other` branch words neutrally.
 */
export function useOvertimeRule(): OvertimeRule | 'NONE' {
  return useAccess().policies?.overtimeRule ?? 'NONE';
}
