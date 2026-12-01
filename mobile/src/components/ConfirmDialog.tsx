import { LogOut, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import { useTheme, withAlpha, type ColorName } from '@/theme';

import { AppButton } from './AppButton';
import { SHEET_DURATION_MS } from './BottomSheet';
import { IconTile } from './IconTile';
import { Text } from './Text';
import { useOverlayTransition } from './useOverlayTransition';

export type ConfirmTone = 'danger' | 'primary';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void;
  /** `danger`: destructive action first in Status/Danger (log out, cancel request). */
  tone?: ConfirmTone;
  /** Icon tile above the title (default log out); `null` for none, as on the cancel-request dialog. */
  icon?: LucideIcon | null;
  /** Shows the confirm button as loading and blocks dismissal. */
  confirming?: boolean;
  /** Extra content between the text and the buttons (e.g. warnings other features register). */
  children?: ReactNode;
  testID?: string;
}

const DIALOG_WIDTH = 342;
const ENTER_OFFSET = 24;
/** Dialog shadow: 0 16 48, scrim colour at 30 % (design/screens/profile/log-out-dialog). */
const SHADOW_ALPHA = 0.3;

/** Confirmation dialog (board "Dialog"): destructive action first, the safe action below. */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  tone = 'danger',
  icon = LogOut,
  confirming = false,
  children,
  testID,
}: ConfirmDialogProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const { mounted, progress } = useOverlayTransition(visible, SHEET_DURATION_MS);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const dialogStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - progress.value) * ENTER_OFFSET }],
  }));

  if (!mounted) return null;

  const tileBackground: ColorName = tone === 'danger' ? 'statusDangerSubtle' : 'accentSubtle';
  const tileColor: ColorName = tone === 'danger' ? 'statusDangerText' : 'textAccent';
  const dismiss = () => {
    if (!confirming) onCancel();
  };

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlayScrim }, scrimStyle]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessible={false} />
      </Animated.View>
      <View style={[styles.center, { padding: theme.space[24] }]} pointerEvents="box-none">
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[
            styles.dialog,
            {
              backgroundColor: theme.colors.surfaceRaised,
              borderRadius: theme.radius.sheet,
              padding: theme.space[24],
              boxShadow: `0px 16px 48px ${withAlpha(theme.colors.overlayScrim.slice(0, 7), SHADOW_ALPHA)}`,
            },
            dialogStyle,
          ]}
        >
          {icon ? <IconTile icon={icon} size={48} background={tileBackground} color={tileColor} /> : null}
          <View style={{ gap: theme.space[8], marginTop: icon ? theme.space[12] : 0 }}>
            <Text variant="headingH2" accessibilityRole="header">
              {title}
            </Text>
            {body ? (
              <Text variant="bodyDefault" color="textSecondary">
                {body}
              </Text>
            ) : null}
          </View>
          {children ? (
            <View style={{ gap: theme.space[8], marginTop: theme.space[16] }}>{children}</View>
          ) : null}
          <View style={{ gap: theme.space[12], marginTop: theme.space[20] }}>
            <AppButton
              label={confirmLabel}
              variant={tone === 'danger' ? 'destructive' : 'primary'}
              onPress={onConfirm}
              loading={confirming}
              testID={testID ? `${testID}-confirm` : undefined}
            />
            <AppButton
              label={cancelLabel}
              variant="secondary"
              onPress={dismiss}
              disabled={confirming}
              testID={testID ? `${testID}-cancel` : undefined}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: DIALOG_WIDTH },
});
