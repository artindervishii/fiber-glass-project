import { Redirect, useLocalSearchParams } from 'expo-router';

import { CorrectionFormScreen } from '@/features/corrections/CorrectionFormScreen';
import { isCorrectionReason } from '@/features/corrections/types';
import { isIsoDate } from '@/features/hours/period';

/**
 * Correction form. Params: `date` (YYYY-MM-DD), optional `reason` (e.g. FORGOT_TO_STOP) and `sessionId`.
 * Opened from day details, Home's missed clock-out card and the "Still working?" sheet.
 */
export default function CorrectionRoute() {
  const { date, reason, sessionId } = useLocalSearchParams<{
    date: string;
    reason?: string;
    sessionId?: string;
  }>();
  if (!isIsoDate(date)) return <Redirect href="/hours" />;
  return (
    <CorrectionFormScreen
      date={date}
      reason={isCorrectionReason(reason) ? reason : null}
      sessionId={sessionId || undefined}
    />
  );
}
