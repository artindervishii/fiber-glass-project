import type { Metadata, Route } from 'next';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { readNext, type SearchParams } from '@/features/auth/params';
import { TwoStepForm } from '@/features/auth/TwoStepForm';
import { AUTH_ROUTES, withNext } from '@/lib/auth/routes';
import { cookieContext, readMfaChallengeCookie } from '@/lib/bff/cookies';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('twoStep.title') };
}

/** Second sign-in step. Without a pending challenge (expired, or opened directly) it starts over at sign-in. */
export default async function TwoStepPage({ searchParams }: { searchParams: SearchParams }) {
  const next = await readNext(searchParams);
  if (!readMfaChallengeCookie(await cookies(), cookieContext(await headers()))) {
    redirect(withNext(AUTH_ROUTES.signIn, next) as Route);
  }
  return <TwoStepForm next={next} />;
}
