import type { MyProfile } from '../types';

/** A `GET /me` answer shaped like the dev seed (test fixture). */
export function profileFixture(overrides: Partial<MyProfile> = {}): MyProfile {
  return {
    id: 'user-1',
    employeeId: 'emp-1',
    employeeNumber: 'FG-2041',
    firstName: 'Arben',
    lastName: 'Krasniqi',
    displayName: 'Arben Krasniqi',
    email: 'arben.krasniqi@fiberglass-aa.test',
    jobTitle: 'Fiber Optic Technician',
    team: { id: 'team-4', name: 'Crew 4 · Underground North' },
    supervisor: { id: 'emp-9', name: 'Markus Vogel', phone: '+49 341 000000' },
    company: { name: 'fiberglass-aa GmbH', city: 'Leipzig', supportEmail: 'office@fiberglass-aa.test' },
    contractedWeeklyMinutes: 2400,
    contractedWorkDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    language: 'en',
    timeZone: 'Europe/Berlin',
    roles: ['EMPLOYEE'],
    notificationPreferences: {
      leaveUpdates: true,
      correctionUpdates: true,
      clockOutReminders: true,
      companyNews: true,
      syncProblems: true,
      workReminders: true,
      quietHours: { enabled: false, start: '20:00', end: '05:30' },
    },
    ...overrides,
  };
}
