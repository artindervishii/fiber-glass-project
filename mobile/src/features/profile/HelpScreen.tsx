import { useRouter } from 'expo-router';
import { Info, KeyRound, Mail, Phone } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { Card, InlineBanner, ListGroup, Screen, ScreenHeader, SettingsRow, Text } from '@/components';
import { useTheme } from '@/theme';

import { useMyProfile } from './api';
import { InfoRow } from './components/InfoRow';

function open(url: string) {
  Linking.openURL(url).catch((error: unknown) => console.warn('Opening a contact link failed', error));
}

/** Profile › Help and support. Not drawn in the design: built from the profile screens' parts. */
export function HelpScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('profile');
  const { data: profile } = useMyProfile();
  const supervisor = profile?.supervisor;
  const company = profile?.company;
  const hasContact = Boolean(supervisor?.phone || company?.supportPhone || company?.supportEmail);

  return (
    <Screen header={<ScreenHeader title={t('help.title')} onBack={() => router.back()} />}>
      <Text variant="bodyDefault" color="textSecondary">
        {t('help.intro')}
      </Text>

      {hasContact ? (
        <ListGroup>
          {supervisor?.phone ? (
            <SettingsRow
              icon={Phone}
              label={t('help.callSupervisor', { name: supervisor.name })}
              caption={t('help.supervisorCaption')}
              onPress={() => open(`tel:${supervisor.phone}`)}
              testID="help-call-supervisor"
            />
          ) : null}
          {company?.supportPhone ? (
            <SettingsRow
              icon={Phone}
              label={t('help.callOffice')}
              caption={company.supportPhone}
              onPress={() => open(`tel:${company.supportPhone}`)}
              testID="help-call-office"
            />
          ) : null}
          {company?.supportEmail ? (
            <SettingsRow
              icon={Mail}
              label={t('help.emailSupport')}
              caption={company.supportEmail}
              onPress={() => open(`mailto:${company.supportEmail}`)}
              testID="help-email"
            />
          ) : null}
        </ListGroup>
      ) : (
        <InlineBanner tone="info" icon={Info} title={t('help.noContact')} />
      )}

      <Card>
        <View style={{ marginVertical: -theme.space[6] }}>
          <InfoRow icon={KeyRound} value={t('help.passwordTitle')} caption={t('help.passwordBody')} />
        </View>
      </Card>
    </Screen>
  );
}
