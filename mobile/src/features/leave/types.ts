import type { components } from '@/api';

type Schemas = components['schemas'];

export type LeaveBalance = Schemas['LeaveBalanceResponse'];
export type LeaveRequest = Schemas['LeaveRequestResponse'];
export type LeavePreview = Schemas['LeavePreviewResponse'];
export type CreateLeaveRequest = Schemas['CreateLeaveRequest'];
export type LeaveDocument = Schemas['DocumentResponse'];
export type LeaveType = LeaveRequest['type'];
export type LeaveStatus = LeaveRequest['status'];

export const LEAVE_TYPES: readonly LeaveType[] = ['ANNUAL', 'SICK', 'UNPAID', 'OTHER'];

export function isLeaveType(value: unknown): value is LeaveType {
  return typeof value === 'string' && (LEAVE_TYPES as readonly string[]).includes(value);
}
