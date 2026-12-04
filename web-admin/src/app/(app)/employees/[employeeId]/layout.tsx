import type { ReactNode } from 'react';
import { EmployeeProfile } from '@/features/employees/profile/EmployeeProfile';

export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ employeeId: string }>;
}) {
  const { employeeId } = await params;
  return <EmployeeProfile employeeId={employeeId}>{children}</EmployeeProfile>;
}
