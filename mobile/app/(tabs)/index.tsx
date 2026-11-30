import { useTranslation } from 'react-i18next';

import { Screen, ScreenHeader } from '@/components';

/** Temporary Home tab until the attendance feature lands. */
export default function HomeTab() {
  const { t } = useTranslation('common');
  return (
    <Screen edges={['top']} header={<ScreenHeader title={t('tabs.home')} />}>
      {null}
    </Screen>
  );
}
