import { useTranslation } from 'react-i18next';

import { Screen, ScreenHeader } from '@/components';

/** Temporary tab screen until the hours feature lands. */
export default function HoursTab() {
  const { t } = useTranslation('common');
  return (
    <Screen edges={['top']} header={<ScreenHeader title={t('tabs.hours')} />}>
      {null}
    </Screen>
  );
}
