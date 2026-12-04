import { z } from 'zod';
import type { CreateEmployee, Employee, UpdateEmployee } from './api';

/*
 * Form models for adding and editing employees. Limits mirror the contract (maxLength); the backend checks
 * everything again and its field errors land on the same fields.
 */

const trimmed = (max: number) => z.string().trim().max(max);
const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === '' || z.email().safeParse(value).success, { message: 'INVALID_FORMAT' });

export const LANGUAGES = ['de', 'en', 'sq'] as const;
export type Language = (typeof LANGUAGES)[number];

export const employeeFormSchema = z.object({
  firstName: trimmed(100).min(1, 'REQUIRED'),
  lastName: trimmed(100).min(1, 'REQUIRED'),
  employeeNumber: trimmed(30).min(1, 'REQUIRED'),
  email: optionalEmail,
  phone: trimmed(50),
  jobTitle: trimmed(150),
  language: z.enum(LANGUAGES).optional(),
  teamId: z.string().optional(),
  hiredOn: z.string().optional(),
  workScheduleId: z.string().optional(),
  roles: z.array(z.string()),
  onboarding: z.enum(['INVITATION', 'ONE_TIME_PASSWORD']),
});

export type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

/** Fields the backend may name in its field errors, in the order they appear on the form. */
export const EMPLOYEE_FORM_FIELDS = [
  'firstName',
  'lastName',
  'employeeNumber',
  'email',
  'phone',
  'jobTitle',
  'language',
  'teamId',
  'hiredOn',
  'workScheduleId',
  'roles',
] as const satisfies readonly (keyof EmployeeFormValues)[];

export const EMPTY_EMPLOYEE_FORM: EmployeeFormValues = {
  firstName: '',
  lastName: '',
  employeeNumber: '',
  email: '',
  phone: '',
  jobTitle: '',
  language: undefined,
  teamId: undefined,
  hiredOn: undefined,
  workScheduleId: undefined,
  roles: ['EMPLOYEE'],
  onboarding: 'INVITATION',
};

/** The create request: blanks are left out, so the company defaults apply. An invitation needs the email. */
export function createBody(values: EmployeeFormValues): CreateEmployee {
  const email = values.email.trim();
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    employeeNumber: values.employeeNumber.trim(),
    ...(email ? { email } : {}),
    ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
    ...(values.jobTitle.trim() ? { jobTitle: values.jobTitle.trim() } : {}),
    ...(values.language ? { language: values.language } : {}),
    ...(values.teamId ? { teamId: values.teamId } : {}),
    ...(values.hiredOn ? { hiredOn: values.hiredOn } : {}),
    ...(values.workScheduleId ? { workScheduleId: values.workScheduleId } : {}),
    roles: values.roles.length > 0 ? values.roles : ['EMPLOYEE'],
    onboarding: email && values.onboarding === 'INVITATION' ? 'INVITATION' : 'ONE_TIME_PASSWORD',
  };
}

export const editFormSchema = z.object({
  firstName: trimmed(100).min(1, 'REQUIRED'),
  lastName: trimmed(100).min(1, 'REQUIRED'),
  email: optionalEmail,
  phone: trimmed(50),
  jobTitle: trimmed(150),
  hiredOn: z.string().optional(),
  leftOn: z.string().optional(),
  workScheduleId: z.string().min(1, 'REQUIRED'),
  timeZone: z.string().min(1, 'REQUIRED'),
  holidayRegion: z.string().min(1, 'REQUIRED'),
});

export type EditFormValues = z.infer<typeof editFormSchema>;

export const EDIT_FORM_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'jobTitle',
  'hiredOn',
  'leftOn',
  'workScheduleId',
  'timeZone',
  'holidayRegion',
] as const satisfies readonly (keyof EditFormValues)[];

export function editValues(employee: Employee): EditFormValues {
  return {
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email ?? '',
    phone: employee.phone ?? '',
    jobTitle: employee.jobTitle ?? '',
    hiredOn: employee.hiredOn,
    leftOn: employee.leftOn,
    workScheduleId: employee.workSchedule.id,
    timeZone: employee.timeZone,
    holidayRegion: employee.holidayRegion,
  };
}

/**
 * The update request replaces every editable field, so values that are not being changed are sent as they are;
 * blanks are left out (absent clears them).
 */
export function updateBody(employee: Employee, changes: Partial<EditFormValues> = {}): UpdateEmployee {
  const values = { ...editValues(employee), ...changes };
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    ...(values.email.trim() ? { email: values.email.trim() } : {}),
    ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
    ...(values.jobTitle.trim() ? { jobTitle: values.jobTitle.trim() } : {}),
    ...(values.hiredOn ? { hiredOn: values.hiredOn } : {}),
    ...(values.leftOn ? { leftOn: values.leftOn } : {}),
    workScheduleId: values.workScheduleId,
    timeZone: values.timeZone,
    holidayRegion: values.holidayRegion,
    version: employee.version,
  };
}
