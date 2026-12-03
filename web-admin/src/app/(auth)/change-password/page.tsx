import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { AuthUnavailable } from '@/features/auth/AuthUnavailable';
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm';
import { readNext, type SearchParams } from '@/features/auth/params';
import { AUTH_ROUTES, safeNextPath, withNext } from '@/lib/auth/routes';
import { getServerAccess } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('changePassword.title') };
}

/** Only for a session the backend restricts until a new password is chosen (after an administrator reset). */
export default async function ChangePasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const next = await readNext(searchParams);
  const result = await getServerAccess();
  switch (result.kind) {
    case 'unauthenticated':
      redirect(withNext(AUTH_ROUTES.signIn, next) as Route);
    case 'mfa-setup-required':
      redirect(withNext(AUTH_ROUTES.twoStepSetup, next) as Route);
    case 'ok':
      redirect(safeNextPath(next) as Route);
    case 'unavailable':
      return <AuthUnavailable reference={result.reference} />;
    case 'password-change-required':
      return <ChangePasswordForm next={next} />;
  }
}
