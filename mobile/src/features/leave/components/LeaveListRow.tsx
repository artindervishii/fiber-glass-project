import { useTranslation } from 'react-i18next';

import { LeaveRequestRow } from '@/components';
import { requestStatusChip } from '@/features/hours/presentation';
import { isLanguage } from '@/i18n';

import { leaveRowCaption } from '../presentation';
import type { LeaveRequest } from '../types';

/** A leave request inside the grouped Upcoming / History cards (leave/overview). */
export function LeaveListRow({ request, onPress }: { request: LeaveRequest; onPress: (id: string) => void }) {
  const { t, i18n } = useTranslation('leave');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  return (
    <LeaveRequestRow
      type={t(`type.${request.type}`)}
      dates={leaveRowCaption(request, language)}
      status={requestStatusChip(request.status)}
      onPress={() => onPress(request.id)}
      testID={`leave-row-${request.id}`}
    />
  );
}
