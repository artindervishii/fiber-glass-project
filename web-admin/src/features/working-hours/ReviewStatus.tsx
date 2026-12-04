'use client';

import { CircleCheck, CircleDashed, MessageCircleQuestion, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type StatusTone, StatusMark } from '@/components/feedback/StatusBadge';
import type { WeekReviewStatus } from './api';

const STYLE: Record<WeekReviewStatus, { tone: StatusTone; icon: typeof CircleCheck; hollow?: boolean }> = {
  NOT_REVIEWED: { tone: 'neutral', icon: CircleDashed, hollow: true },
  APPROVED: { tone: 'success', icon: CircleCheck },
  CLARIFICATION_REQUESTED: { tone: 'warning', icon: MessageCircleQuestion },
  REOPENED: { tone: 'info', icon: RotateCcw },
};

/** A week's review status: icon plus label, never colour alone. Nothing is locked; a reopened week says so. */
export function ReviewStatus({ status, className }: { status: WeekReviewStatus; className?: string }) {
  const t = useTranslations('hours.reviewStatus');
  const style = STYLE[status];
  return (
    <StatusMark tone={style.tone} icon={style.icon} hollow={style.hollow} className={className}>
      {t(status)}
    </StatusMark>
  );
}
