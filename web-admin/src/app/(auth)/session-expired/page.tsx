import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { readIdleMinutes, readNext, type SearchParams } from '@/features/auth/params';
import { SignInForm } from '@/features/auth/SignInForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('sessionExpired.title') };
}

/**
 * Where ended sessions land (the proxy clears the cookies first): sign in again and return to `next`. `idle` says
 * the browser signed out after that many minutes without input.
 */
export default async function SessionExpiredPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <SignInForm
      next={await readNext(searchParams)}
      sessionExpired
      idleMinutes={await readIdleMinutes(searchParams)}
    />
  );
}
