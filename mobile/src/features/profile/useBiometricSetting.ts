import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  authenticateWithBiometrics,
  getBiometricKind,
  setBiometricUnlockEnabled,
  useBiometricPreference,
  type BiometricKind,
} from '@/features/auth';

/**
 * The "Sign in with Face ID / fingerprint" setting. Turning it on asks for the biometric once, so the
 * person proves the enrolled face or finger is theirs before the app relies on it.
 */
export function useBiometricSetting() {
  const { t } = useTranslation(['profile', 'common']);
  const enabled = useBiometricPreference((s) => s.enabled);
  const [kind, setKind] = useState<BiometricKind>('none');

  useEffect(() => {
    let live = true;
    getBiometricKind().then(
      (available) => {
        if (live) setKind(available);
      },
      (error: unknown) => console.warn('Biometric check failed', error),
    );
    return () => {
      live = false;
    };
  }, []);

  const setEnabled = useCallback(
    async (next: boolean) => {
      if (!next) {
        setBiometricUnlockEnabled(false);
        return;
      }
      try {
        const confirmed = await authenticateWithBiometrics(
          t('profile:settings.biometricConfirm'),
          t('common:actions.cancel'),
        );
        if (confirmed) setBiometricUnlockEnabled(true);
      } catch (error) {
        console.warn('Biometric confirmation failed', error);
      }
    },
    [t],
  );

  return { available: kind !== 'none', kind, enabled, setEnabled };
}
