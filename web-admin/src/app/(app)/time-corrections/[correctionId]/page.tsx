import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CorrectionReview } from '@/features/corrections/CorrectionReview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('corrections');
  return { title: t('review.pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ correctionId: string }> }) {
  const { correctionId } = await params;
  return <CorrectionReview key={correctionId} id={correctionId} />;
}
