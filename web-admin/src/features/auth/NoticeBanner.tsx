'use client';

import { useTranslations } from 'next-intl';
import { Banner, type BannerTone } from '@/components/feedback/Banner';

export interface AuthNotice {
  tone: Extract<BannerTone, 'info' | 'danger'>;
  title: string;
  body?: string;
  /** The problem `reference`, so support can find the request. */
  reference?: string;
}

/** The banner between the card title and the form: a sign-in failure, or why the user was signed out. */
export function NoticeBanner({ notice }: { notice: AuthNotice }) {
  const t = useTranslations('errors');
  return (
    <Banner tone={notice.tone} title={notice.title}>
      {notice.body ? <p>{notice.body}</p> : null}
      {notice.reference ? (
        <p className="fga-caption">{t('reference', { reference: notice.reference })}</p>
      ) : null}
    </Banner>
  );
}
