import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { AccessDeniedCard } from '@/features/auth/AccessDeniedCard';
import { AuthUnavailable } from '@/features/auth/AuthUnavailable';
import { AUTH_ROUTES } from '@/lib/auth/routes';
import { getServerAccess, getServerProfile } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('accessDenied.title') };
}

/** Accounts that may not use the dashboard (mobile app only). Renders with or without a session. */
export default async function AccessDeniedPage() {
  const result = await getServerAccess();
  switch (result.kind) {
    case 'password-change-required':
      redirect(AUTH_ROUTES.changePassword);
    case 'mfa-setup-required':
      redirect(AUTH_ROUTES.twoStepSetup);
    case 'unavailable':
      return <AuthUnavailable reference={result.reference} />;
    case 'unauthenticated':
      return <AccessDeniedCard signedIn={false} />;
    case 'ok':
      break;
  }
  if (result.access.canUseDashboard) redirect('/' as Route);
  const profile = await getServerProfile(result.access.employeeId);
  return (
    <AccessDeniedCard
      signedIn
      account={
        profile
          ? { name: profile.displayName, employeeNumber: profile.employeeNumber, team: profile.team?.name }
          : undefined
      }
    />
  );
}
