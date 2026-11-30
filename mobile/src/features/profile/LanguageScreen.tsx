import { useRouter } from 'expo-router';
import { Info } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { InlineBanner, Screen, ScreenHeader } from '@/components';
import { LanguageOptions } from '@/features/auth/components/LanguageOptions';
import { formatTime, formatWeekdayShortDate } from '@/i18n/format';

import { syncLanguagePreference } from './api';

/** Profile › Language (design/screens/profile/language). Applies at once and tells the server. */
export function LanguageScreen() {
  const router = useRouter();
  const { t } = useTranslation('profile');
  const now = new Date();
  const example = `${formatWeekdayShortDate(now)} · ${formatTime(now)}`;
  return (
    <Screen header={<ScreenHeader title={t('language.title')} onBack={() => router.back()} />}>
      <LanguageOptions onChanged={(language) => syncLanguagePreference(language)} />
      <InlineBanner
        tone="info"
        icon={Info}
        title={t('language.changesTitle')}
        body={t('language.changesBody', { example })}
      />
    </Screen>
  );
}
