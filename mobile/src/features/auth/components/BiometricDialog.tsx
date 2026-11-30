import { Fingerprint, ScanFace } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, View } from 'react-native';

import { AppButton, IconTile, Text } from '@/components';
import { useTheme } from '@/theme';

import type { BiometricKind } from '../biometrics';

interface BiometricDialogProps {
  visible: boolean;
  kind: BiometricKind;
  /** "Arben Krasniqi (FG-2041)". */
  who: string;
  onUsePassword: () => void;
  onCancel: () => void;
}

const DIALOG_WIDTH = 342;
const TILE = 72;

/** Biometric prompt card from design/screens/login/face-id, shown while the system check runs (iOS). */
export function BiometricDialog({ visible, kind, who, onUsePassword, onCancel }: BiometricDialogProps) {
  const theme = useTheme();
  const { t } = useTranslation(['auth', 'common']);
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={[styles.scrim, { backgroundColor: theme.colors.overlayScrim, padding: theme.space[24] }]}>
        <View
          accessibilityViewIsModal
          style={[
            styles.dialog,
            {
              backgroundColor: theme.colors.surfaceRaised,
              borderRadius: theme.radius.sheet,
              padding: theme.space[24],
              gap: theme.space[12],
            },
          ]}
        >
          <IconTile
            icon={kind === 'fingerprint' ? Fingerprint : ScanFace}
            size={TILE}
            iconSize={36}
            background="accentSubtle"
            color="textAccent"
          />
          <Text variant="headingH2" align="center" accessibilityRole="header">
            {kind === 'fingerprint' ? t('auth:unlock.fingerprintTitle') : t('auth:unlock.faceIdTitle')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary" align="center">
            {t('auth:unlock.signInAs', { who })}
          </Text>
          <View style={[styles.actions, { gap: theme.space[8], marginTop: theme.space[8] }]}>
            <AppButton label={t('auth:unlock.usePassword')} variant="secondary" onPress={onUsePassword} />
            <AppButton label={t('common:actions.cancel')} variant="text" size="compact" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: DIALOG_WIDTH, alignItems: 'center' },
  actions: { alignSelf: 'stretch' },
});
