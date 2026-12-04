import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/features/shell/AppShell';
import { ServerUnavailable } from '@/features/shell/ServerUnavailable';
import { AUTH_ROUTES } from '@/lib/auth/routes';
import { getServerAccess, getServerProfile, getSessionIdleMinutes } from '@/lib/auth/server';
import { parseSidebar, SIDEBAR_COOKIE } from '@/lib/preferences/sidebar';

/**
 * Every dashboard page: asks the backend what the account may do. The proxy has already sent signed-out
 * visitors to sign-in and refreshed the session; this handles what only the backend knows.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const result = await getServerAccess();
  switch (result.kind) {
    case 'unauthenticated':
      redirect(AUTH_ROUTES.sessionExpired);
    case 'password-change-required':
      redirect(AUTH_ROUTES.changePassword);
    case 'mfa-setup-required':
      redirect(AUTH_ROUTES.twoStepSetup);
    case 'unavailable':
      return <ServerUnavailable reference={result.reference} />;
    case 'ok':
      break;
  }
  if (!result.access.canUseDashboard) redirect(AUTH_ROUTES.accessDenied);

  const profile = await getServerProfile(result.access.employeeId);
  const sidebar = parseSidebar((await cookies()).get(SIDEBAR_COOKIE)?.value);
  const idleMinutes = await getSessionIdleMinutes();
  return (
    <AppShell access={result.access} profile={profile} sidebar={sidebar} idleMinutes={idleMinutes}>
      {children}
    </AppShell>
  );
}
