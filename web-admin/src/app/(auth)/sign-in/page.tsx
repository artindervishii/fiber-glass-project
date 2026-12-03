import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { readNext, type SearchParams } from '@/features/auth/params';
import { SignInForm } from '@/features/auth/SignInForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('signIn.title') };
}

export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  return <SignInForm next={await readNext(searchParams)} />;
}
