import { LocateOff, MapPin, MapPinOff, Square } from 'lucide-react-native';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, BottomSheet, Icon, InlineBanner, Spinner, Text } from '@/components';
import { useTheme } from '@/theme';

export type StopLocationState =
  | { kind: 'locating' }
  | { kind: 'captured'; address: string | null }
  | { kind: 'unavailable' }
  | { kind: 'denied' };

export interface StopWorkSheetProps {
  visible: boolean;
  /** "8:27 h" */
  worked: string;
  /** "07:12 – 16:24" */
  range: string;
  /** "0:45 h" */
  breakTotal: string;
  jobSiteName?: string;
  location: StopLocationState;
  confirming: boolean;
  onConfirm: () => void;
  onKeepWorking: () => void;
}

/** "Stop work for today?" (design/screens/home/e-stop-confirmation, field/stop-without-gps). */
export function StopWorkSheet({
  visible,
  worked,
  range,
  breakTotal,
  jobSiteName,
  location,
  confirming,
  onConfirm,
  onKeepWorking,
}: StopWorkSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  const rows: { label: string; value: string; variant: 'displayStat' | 'numeralBody' | 'bodyStrong' }[] = [
    { label: t('stop.worked'), value: worked, variant: 'displayStat' },
    { label: t('stop.range'), value: range, variant: 'numeralBody' },
    { label: t('stop.break'), value: breakTotal, variant: 'numeralBody' },
    ...(jobSiteName
      ? [{ label: t('stop.jobSite'), value: jobSiteName, variant: 'bodyStrong' as const }]
      : []),
  ];

  let note: React.ReactNode;
  if (location.kind === 'unavailable' || location.kind === 'denied') {
    note = (
      <InlineBanner
        tone="warning"
        icon={location.kind === 'denied' ? MapPinOff : LocateOff}
        title={location.kind === 'denied' ? t('stop.noPermissionTitle') : t('stop.noGpsTitle')}
        body={t('stop.noGpsBody')}
        testID="stop-no-gps"
      />
    );
  } else {
    note = (
      <View style={[styles.row, { gap: theme.space[8] }]}>
        {location.kind === 'locating' ? (
          <Spinner size={theme.size.iconMd} color={theme.colors.textSecondary} />
        ) : (
          <Icon icon={MapPin} size={theme.size.iconMd} color={theme.colors.textSecondary} />
        )}
        <Text variant="bodySmall" color="textSecondary" style={styles.flex}>
          {location.kind === 'locating'
            ? t('stop.locating')
            : location.address
              ? t('stop.endLocation', { address: location.address })
              : t('stop.endLocationNoAddress')}
        </Text>
      </View>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onKeepWorking}
      title={t('stop.title')}
      subtitle={t('stop.subtitle')}
      testID="stop-sheet"
      footer={
        <>
          <AppButton
            label={t('stop.confirm')}
            variant="destructive"
            icon={Square}
            iconFilled
            loading={confirming}
            onPress={onConfirm}
            testID="stop-confirm"
          />
          <AppButton
            label={t('stop.keepWorking')}
            variant="secondary"
            onPress={onKeepWorking}
            testID="stop-keep"
          />
        </>
      }
    >
      <View style={{ gap: theme.space[16] }}>
        <View
          style={[
            styles.card,
            {
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.card,
              paddingHorizontal: theme.space[16],
              backgroundColor: theme.colors.surfaceDefault,
            },
          ]}
        >
          {rows.map((row, index) => (
            <Fragment key={row.label}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: theme.colors.borderDefault }]} />
              ) : null}
              <View style={[styles.summaryRow, { minHeight: theme.size.button, gap: theme.space[12] }]}>
                <Text variant="bodyDefault" color="textSecondary">
                  {row.label}
                </Text>
                <Text variant={row.variant} numberOfLines={1} style={styles.value}>
                  {row.value}
                </Text>
              </View>
            </Fragment>
          ))}
        </View>
        {note}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { flexShrink: 1, textAlign: 'right' },
  divider: { height: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
});
