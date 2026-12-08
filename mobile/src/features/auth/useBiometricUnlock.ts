import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { haptics } from '@/components';

import { authenticateWithBiometrics, getBiometricKind, type BiometricKind } from './biometrics';
import { unlockSession } from './session';

export interface BiometricUnlock {
  kind: BiometricKind;
  /** The system prompt is showing. */
  prompting: boolean;
  /** The last attempt was cancelled or did not match. */
  failed: boolean;
  start: () => Promise<void>;
  cancel: () => void;
}

/**
 * Biometric unlock of the stored session (unlock mode of the login screen). Prompts once on open, or once
 * `autoPromptAllowed` turns true (after the start splash); the system prompt's negative button is "Use
 * password instead".
 */
export function useBiometricUnlock(active: boolean, autoPromptAllowed = true): BiometricUnlock {
  const { t } = useTranslation(['auth', 'common']);
  const [kind, setKind] = useState<BiometricKind>('none');
  const [prompting, setPrompting] = useState(false);
  const [failed, setFailed] = useState(false);
  const autoPrompted = useRef(false);

  const start = useCallback(async () => {
    setFailed(false);
    setPrompting(true);
    try {
      const ok = await authenticateWithBiometrics(t('auth:unlock.prompt'), t('auth:unlock.usePassword'));
      if (ok) {
        haptics.success();
        unlockSession();
      } else {
        setFailed(true);
      }
    } catch (error) {
      console.warn('Biometric prompt failed', error);
      setFailed(true);
    } finally {
      setPrompting(false);
    }
  }, [t]);

  useEffect(() => {
    if (!active) return;
    let live = true;
    getBiometricKind().then(
      (available) => {
        if (!live) return;
        setKind(available);
        if (available !== 'none' && autoPromptAllowed && !autoPrompted.current) {
          autoPrompted.current = true;
          void start();
        }
      },
      (error: unknown) => console.warn('Biometric check failed', error),
    );
    return () => {
      live = false;
    };
  }, [active, autoPromptAllowed, start]);

  const cancel = useCallback(() => {
    if (Platform.OS === 'android') {
      LocalAuthentication.cancelAuthenticate().catch((error: unknown) =>
        console.warn('Cancelling the biometric prompt failed', error),
      );
    }
    setPrompting(false);
  }, []);

  return { kind, prompting, failed, start, cancel };
}
