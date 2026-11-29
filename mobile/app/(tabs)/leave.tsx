import { useTranslation } from 'react-i18next';

import { Screen, ScreenHeader } from '@/components';

/** Temporary tab screen until the leave feature lands. */
export default function LeaveTab() {
  const { t } = useTranslation('common');
  return (
    <Screen edges={['top']} header={<ScreenHeader title={t('tabs.leave')} />}>
      {null}
    </Screen>
  );
}
