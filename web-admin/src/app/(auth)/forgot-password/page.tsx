import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('forgotPassword.title') };
}

/** Forgot password: asks for the login and sends a reset link by email. */
export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
