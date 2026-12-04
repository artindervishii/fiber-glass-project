import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SetPasswordForm } from '@/features/auth/SetPasswordForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('setPassword.resetTitle') };
}

/** Opened from a password-reset email; the token is in the address's fragment (#token=…). */
export default function ResetPasswordPage() {
  return <SetPasswordForm purpose="PASSWORD_RESET" />;
}
