import { Check, Clock, MapPin, TriangleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton, BottomSheet, Icon, IconTile, Text } from '@/components';
import { useTheme, withAlpha } from '@/theme';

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

/** Abstract map tile with the saved position (no map data: the address line says where). */
function PositionTile({ label }: { label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.map,
        { backgroundColor: c.surfaceSunken, borderRadius: theme.radius.card, borderColor: c.borderDefault },
      ]}
    >
      <View style={[styles.block, { backgroundColor: c.statusSuccessSubtle }]} />
      <View style={[styles.roadH, { backgroundColor: c.surfaceDefault }]} />
      <View style={[styles.roadH2, { backgroundColor: c.surfaceDefault }]} />
      <View style={[styles.roadV, { backgroundColor: c.surfaceDefault }]} />
      <View style={[styles.roadDiag, { backgroundColor: c.surfaceDefault }]} />
      <View style={[styles.halo, { backgroundColor: withAlpha(c.accentDefault, 0.18) }]} />
      <View style={[styles.dot, { backgroundColor: c.surfaceBrand, borderColor: c.textOnBrand }]}>
        <View style={[styles.dotCentre, { backgroundColor: c.brandFiberCyan }]} />
      </View>
    </View>
  );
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
          <Pressable
            onPress={onUndo}
            accessibilityRole="button"
            testID="work-started-undo"
            style={({ pressed }) => [
              styles.undo,
              { minHeight: theme.size.touchMinimum, borderRadius: theme.radius.control },
              pressed ? { backgroundColor: theme.colors.statusDangerSubtle } : null,
            ]}
          >
            <Text variant="labelButton" color="statusDangerText">
              {t('started.undo')}
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={{ gap: theme.space[16] }}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <IconTile icon={Check} background="statusSuccessSubtle" color="statusSuccessText" size={48} round />
          <View style={styles.flex}>
            <Text variant="headingH2">{t('started.title')}</Text>
            <Text variant="bodySmall" color="textSecondary">
              {t('started.subtitle', { date, time })}
            </Text>
          </View>
        </View>
        {captured ? <PositionTile label={t('started.mapLabel')} /> : null}
        <View>
          <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[8] }]}>
            <Icon
              icon={captured ? MapPin : TriangleAlert}
              size={theme.size.icon}
              color={captured ? theme.colors.textAccent : theme.colors.statusWarningText}
            />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{captured ? positionTitle : t('started.flaggedTitle')}</Text>
              <Text variant="labelCaption" color="textTertiary">
                {captured
                  ? positionCaption
                  : flagged
                    ? t('started.flaggedCaption')
                    : t('started.noLocationCaption')}
              </Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.colors.borderDefault }]} />
          <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[8] }]}>
            <Icon icon={Clock} size={theme.size.icon} color={theme.colors.textAccent} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{t('started.startTime', { time })}</Text>
              {jobSiteName ? (
                <Text variant="labelCaption" color="textTertiary">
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

const MAP_HEIGHT = 150;
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  undo: { alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth * 2 },
  map: { height: MAP_HEIGHT, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  block: { position: 'absolute', left: 0, top: 0, width: '34%', height: '35%' },
  roadH: { position: 'absolute', left: 0, right: 0, top: '40%', height: 12 },
  roadH2: { position: 'absolute', left: 0, width: '40%', top: '75%', height: 8 },
  roadV: { position: 'absolute', top: 0, bottom: 0, left: '36%', width: 12 },
  roadDiag: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    right: '20%',
    width: 12,
    transform: [{ rotate: '-18deg' }],
  },
  halo: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    left: '50%',
    top: '50%',
    marginLeft: -28,
    marginTop: -28,
  },
  dot: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    left: '50%',
    top: '50%',
    marginLeft: -9,
    marginTop: -9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotCentre: { width: 6, height: 6, borderRadius: 3 },
});
