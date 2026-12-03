import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { AuthUnavailable } from '@/features/auth/AuthUnavailable';
import { readNext, type SearchParams } from '@/features/auth/params';
import { TwoStepSetup } from '@/features/auth/TwoStepSetup';
import { AUTH_ROUTES, safeNextPath, withNext } from '@/lib/auth/routes';
import { getServerAccess } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('twoStepSetup.title') };
}

/** Only for a session the backend restricts until two-step sign-in is set up. */
export default async function TwoStepSetupPage({ searchParams }: { searchParams: SearchParams }) {
  const next = await readNext(searchParams);
  const result = await getServerAccess();
  switch (result.kind) {
    case 'unauthenticated':
      redirect(withNext(AUTH_ROUTES.signIn, next) as Route);
    case 'password-change-required':
      redirect(withNext(AUTH_ROUTES.changePassword, next) as Route);
    case 'ok':
      redirect(safeNextPath(next) as Route);
    case 'unavailable':
      return <AuthUnavailable reference={result.reference} />;
    case 'mfa-setup-required':
      return <TwoStepSetup next={next} />;
  }
}
