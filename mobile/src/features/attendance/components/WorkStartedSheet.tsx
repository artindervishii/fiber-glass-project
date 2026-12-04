import { CircleCheck, Clock, MapPin, TriangleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, BottomSheet, Icon, Text } from '@/components';
import { useTheme } from '@/theme';

import type { ShortAddress } from '../location';

/** Handoff 4: "The Work started sheet closes by itself after 3 seconds." */
export const WORK_STARTED_AUTO_CLOSE_MS = 3000;

export interface WorkStartedSheetProps {
  visible: boolean;
  /** "Friday, 27 Nov" and "07:12". */
  date: string;
  time: string;
  jobSiteName?: string;
  /** Position saved; absent for a start flagged for review. */
  captured: boolean;
  /** Without a position while the company requires one. */
  flagged: boolean;
  accuracyMeters?: number;
  address: ShortAddress | null;
  onClose: () => void;
  onUndo: () => void;
}

/** "Work started" (design/screens/home/b-work-started): closes after 3 s; Undo discards the start. */
export function WorkStartedSheet({
  visible,
  date,
  time,
  jobSiteName,
  captured,
  flagged,
  accuracyMeters,
  address,
  onClose,
  onUndo,
}: WorkStartedSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('attendance');

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onClose, WORK_STARTED_AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [visible, onClose]);

  const accuracy =
    accuracyMeters !== undefined ? t('started.accuracy', { meters: accuracyMeters }) : undefined;
  const positionTitle = address?.street ?? t('started.positionSaved');
  const positionCaption =
    address?.place && accuracyMeters !== undefined
      ? t('started.placeAccuracy', { place: address.place, meters: accuracyMeters })
      : accuracy;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      testID="work-started-sheet"
      footer={
        <View style={{ gap: theme.space[12] }}>
          <AppButton label={t('started.gotIt')} onPress={onClose} testID="work-started-ok" />
          <Text variant="labelCaption" color="textTertiary" style={styles.center}>
            {t('started.autoClose')}
          </Text>
          <AppButton
            label={t('started.undo')}
            variant="destructive-text"
            onPress={onUndo}
            testID="work-started-undo"
          />
        </View>
      }
    >
      <View style={{ gap: theme.space[16] }}>
        <View style={{ gap: theme.space[12] }}>
          <Icon icon={CircleCheck} size={theme.size.icon} color={theme.colors.statusSuccessText} />
          <View>
            <Text variant="headingH2" accessibilityRole="header">
              {t('started.title')}
            </Text>
            <Text variant="bodySmall" color="textSecondary">
              {t('started.subtitle', { date, time })}
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.details,
            {
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.card,
              paddingHorizontal: theme.space[16],
            },
          ]}
        >
          <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[12] }]}>
            <Icon
              icon={captured ? MapPin : TriangleAlert}
              size={theme.size.iconMd}
              color={captured ? theme.colors.textSecondary : theme.colors.statusWarningText}
            />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{captured ? positionTitle : t('started.flaggedTitle')}</Text>
              <Text variant="labelCaption" color="textSecondary">
                {captured
                  ? positionCaption
                  : flagged
                    ? t('started.flaggedCaption')
                    : t('started.noLocationCaption')}
              </Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.colors.borderDefault }]} />
          <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[12] }]}>
            <Icon icon={Clock} size={theme.size.iconMd} color={theme.colors.textSecondary} />
            <View style={styles.flex}>
              <Text variant="bodyStrong" tabular>
                {t('started.startTime', { time })}
              </Text>
              {jobSiteName ? (
                <Text variant="labelCaption" color="textSecondary">
                  {jobSiteName}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  details: { borderWidth: 1 },
  divider: { height: 1 },
});
