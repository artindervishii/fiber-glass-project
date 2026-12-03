import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SetPasswordForm } from '@/features/auth/SetPasswordForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('setPassword.invitationPageTitle') };
}

/** Opened from an invitation email: the new employee chooses a password (#token=… in the address). */
export default function AcceptInvitationPage() {
  return <SetPasswordForm purpose="INVITATION" />;
}
