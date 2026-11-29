import { StatusBar } from 'expo-status-bar';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, haptics, InlineBanner, Logo, Screen, Text } from '@/components';
import { useTheme } from '@/theme';

import { authenticateWithBiometrics, getBiometricKind, type BiometricKind } from './biometrics';
import { signOut, unlockSession, useSessionStore } from './session';

/** Biometric unlock of an existing session; falls back to signing in with the password. */
export function UnlockScreen() {
  const theme = useTheme();
  const { t } = useTranslation(['auth', 'common']);
  const name = useSessionStore((s) => s.user?.displayName ?? '');
  const [kind, setKind] = useState<BiometricKind>('none');
  const [failed, setFailed] = useState(false);

  const attempt = useCallback(async () => {
    setFailed(false);
    try {
      const ok = await authenticateWithBiometrics(t('auth:unlock.prompt'), t('common:actions.cancel'));
      if (ok) {
        haptics.success();
        unlockSession();
      } else {
        setFailed(true);
      }
    } catch (error) {
      console.warn('Biometric prompt failed', error);
      setFailed(true);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    getBiometricKind().then(
      (k) => {
        if (!active) return;
        setKind(k);
        if (k !== 'none') void attempt();
      },
      (error: unknown) => console.warn('Biometric check failed', error),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <Screen
      footerMode="pinned"
      footer={
        <>
          {kind !== 'none' ? (
            <AppButton
              label={kind === 'face' ? t('auth:unlock.faceId') : t('auth:unlock.fingerprint')}
              icon={kind === 'face' ? ScanFace : Fingerprint}
              onPress={attempt}
              testID="unlock-biometric"
            />
          ) : null}
          <AppButton
            label={t('auth:unlock.usePassword')}
            variant="secondary"
            onPress={() => signOut({ revoke: false })}
            testID="unlock-password"
          />
        </>
      }
    >
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.centre, { gap: theme.space[16] }]}>
        <Logo variant={theme.scheme === 'dark' ? 'onBrand' : 'onLight'} size={56} markOnly />
        <Text variant="headingH1" align="center">
          {t('auth:unlock.title')}
        </Text>
        <Text variant="bodyDefault" color="textSecondary" align="center">
          {t('auth:unlock.subtitle', { name })}
        </Text>
        {failed ? <InlineBanner tone="warning" title={t('auth:unlock.failed')} /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
