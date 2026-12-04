import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { JobSiteRedirect } from '@/features/projects/JobSiteRedirect';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('projects');
  return { title: t('sites.pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ jobSiteId: string }> }) {
  const { jobSiteId } = await params;
  return <JobSiteRedirect key={jobSiteId} id={jobSiteId} />;
}
