import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Check, CircleCheck, CircleX, Crosshair, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import {
  AppButton,
  BottomSheet,
  Card,
  IconTile,
  ListGroup,
  Screen,
  ScreenHeader,
  StatusChip,
  Text,
} from '@/components';
import { useTheme } from '@/theme';

import { useMyProfile } from './api';
import { InfoRow } from './components/InfoRow';

type PermissionState = 'granted' | 'denied' | 'undetermined';

/** Location permission, re-read whenever the app comes back (e.g. from the phone settings). */
function useLocationPermission(): PermissionState {
  const [state, setState] = useState<PermissionState>('undetermined');
  const read = useCallback(() => {
    Location.getForegroundPermissionsAsync().then(
      (result) => setState(result.granted ? 'granted' : result.canAskAgain ? 'undetermined' : 'denied'),
      (error: unknown) => console.warn('Reading the location permission failed', error),
    );
  }, []);
  useEffect(() => {
    read();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') read();
    });
    return () => subscription.remove();
  }, [read]);
  return state;
}

/** Profile › Privacy and location (design/screens/profile/privacy-location). */
export function PrivacyScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('profile');
  const { t: tCommon } = useTranslation('common');
  const permission = useLocationPermission();
  const { data: profile } = useMyProfile();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const supportEmail = profile?.company.supportEmail;

  const permissionText =
    permission === 'granted'
      ? t('privacy.permissionGranted')
      : permission === 'denied'
        ? t('privacy.permissionDenied')
        : t('privacy.permissionUnknown');

  return (
    <Screen
      header={<ScreenHeader title={t('privacy.title')} onBack={() => router.back()} />}
      footer={
        <>
          <AppButton
            label={t('privacy.openSettings')}
            variant="secondary"
            onPress={() => {
              Linking.openSettings().catch((error: unknown) =>
                console.warn('Opening settings failed', error),
              );
            }}
          />
          <AppButton label={t('privacy.readNotice')} variant="text" onPress={() => setNoticeOpen(true)} />
        </>
      }
    >
      <View style={[styles.headline, { gap: theme.space[12] }]}>
        <IconTile icon={Crosshair} size={48} background="accentSubtle" color="textAccent" />
        <Text variant="headingH2" style={styles.flex} accessibilityRole="header">
          {t('privacy.headline')}
        </Text>
      </View>

      <ListGroup>
        <InfoRow
          icon={CircleCheck}
          iconColor="statusSuccessText"
          value={t('privacy.start')}
          caption={t('privacy.startCaption')}
        />
        <InfoRow
          icon={CircleCheck}
          iconColor="statusSuccessText"
          value={t('privacy.stop')}
          caption={t('privacy.stopCaption')}
        />
        <InfoRow
          icon={CircleX}
          iconColor="statusDangerText"
          value={t('privacy.never')}
          caption={t('privacy.neverCaption')}
        />
      </ListGroup>

      <Card>
        <View style={{ gap: theme.space[4] }}>
          <Text variant="labelGroup" color="textTertiary">
            {t('privacy.whyLabel')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary">
            {t('privacy.why')}
          </Text>
          <Text variant="labelGroup" color="textTertiary" style={{ marginTop: theme.space[8] }}>
            {t('privacy.whoLabel')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary">
            {t('privacy.who')}
          </Text>
        </View>
      </Card>

      <Card>
        <View style={[styles.headline, { gap: theme.space[12] }]}>
          <View style={styles.flex}>
            <Text variant="labelCaption" color="textTertiary">
              {t('privacy.permissionLabel')}
            </Text>
            <Text variant="bodyStrong">{permissionText}</Text>
          </View>
          <StatusChip
            tone={permission === 'granted' ? 'success' : 'neutral'}
            icon={permission === 'granted' ? Check : X}
            label={permission === 'granted' ? t('privacy.on') : t('privacy.off')}
          />
        </View>
      </Card>

      <BottomSheet
        visible={noticeOpen}
        onClose={() => setNoticeOpen(false)}
        title={t('privacy.noticeTitle')}
        footer={<AppButton label={tCommon('actions.done')} onPress={() => setNoticeOpen(false)} />}
      >
        <Text variant="bodyDefault" color="textSecondary">
          {t('privacy.noticeBody')}
        </Text>
        {supportEmail ? (
          <Text variant="bodyDefault" color="textSecondary">
            {t('privacy.noticeContact', { email: supportEmail })}
          </Text>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headline: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
