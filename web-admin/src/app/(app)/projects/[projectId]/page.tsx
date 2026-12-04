import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ProjectPage } from '@/features/projects/ProjectPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('projects');
  return { title: t('detail.pageTitle') };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ site?: string | string[] }>;
}) {
  const { projectId } = await params;
  const { site } = await searchParams;
  return <ProjectPage key={projectId} id={projectId} site={typeof site === 'string' ? site : undefined} />;
}
