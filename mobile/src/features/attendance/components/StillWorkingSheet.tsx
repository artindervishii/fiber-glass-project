import { Clock, Square } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, BottomSheet, IconTile, Text } from '@/components';
import { useTheme } from '@/theme';

export interface StillWorkingSheetProps {
  visible: boolean;
  /** Daily limit in hours ("10"). */
  limitHours: string;
  /** Session start ("07:05"). */
  since: string;
  /** Rules say the server ends an unconfirmed session at midnight. */
  autoStopsAtMidnight: boolean;
  busy: 'stop' | 'earlier' | 'confirm' | null;
  onStopNow: () => void;
  onStoppedEarlier: () => void;
  onStillWorking: () => void;
}

/** The check at the daily limit (design/screens/field/still-working-check; CLAUDE.md "Daily limit"). */
export function StillWorkingSheet({
  visible,
  limitHours,
  since,
  autoStopsAtMidnight,
  busy,
  onStopNow,
  onStoppedEarlier,
  onStillWorking,
}: StillWorkingSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  return (
    <BottomSheet
      visible={visible}
      onClose={onStillWorking}
      dismissible={false}
      testID="still-working-sheet"
      footer={
        <>
          <AppButton
            label={t('limit.stopNow')}
            variant="destructive"
            icon={Square}
            iconFilled
            loading={busy === 'stop'}
            disabled={busy !== null && busy !== 'stop'}
            onPress={onStopNow}
            testID="limit-stop"
          />
          <AppButton
            label={t('limit.stoppedEarlier')}
            variant="secondary"
            icon={Clock}
            loading={busy === 'earlier'}
            disabled={busy !== null && busy !== 'earlier'}
            onPress={onStoppedEarlier}
            testID="limit-earlier"
          />
          <AppButton
            label={t('limit.stillWorking')}
            variant="text"
            loading={busy === 'confirm'}
            disabled={busy !== null && busy !== 'confirm'}
            onPress={onStillWorking}
            testID="limit-confirm"
          />
          {autoStopsAtMidnight ? (
            <Text variant="labelCaption" color="textTertiary" style={styles.center}>
              {t('limit.footer')}
            </Text>
          ) : null}
        </>
      }
    >
      <View style={{ gap: theme.space[12] }}>
        <IconTile icon={Clock} background="statusWarningSubtle" color="statusWarningText" size={56} />
        <Text variant="headingH2" accessibilityRole="header">
          {t('limit.title')}
        </Text>
        <Text variant="bodyDefault" color="textSecondary">
          {t('limit.body', { hours: limitHours, time: since })}
        </Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
