import { Crosshair, Info, LocateOff, MapPinOff } from 'lucide-react-native';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppButton, BottomSheet, Icon, InlineBanner, Text, type LucideIcon } from '@/components';
import { useTheme, type ColorName } from '@/theme';

function SheetHeading({
  title,
  body,
  icon,
  iconColor,
}: {
  title: string;
  body: string;
  icon: LucideIcon;
  iconColor: ColorName;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space[12] }}>
      <Icon icon={icon} size={theme.size.icon} color={theme.colors[iconColor]} />
      <Text variant="headingH2" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="bodyDefault" color="textSecondary">
        {body}
      </Text>
    </View>
  );
}

function Footnote({ children }: { children: string }) {
  return (
    <Text variant="labelCaption" color="textTertiary" style={styles.center}>
      {children}
    </Text>
  );
}

export interface GpsUnavailableSheetProps {
  visible: boolean;
  reason: 'timeout' | 'servicesOff' | 'error';
  supervisorName?: string;
  retrying: boolean;
  onRetry: () => void;
  onStartFlagged: () => void;
  onClose: () => void;
}

/** No fix at start (design/screens/location/gps-unavailable): Try again, or start flagged for review. */
export function GpsUnavailableSheet({
  visible,
  reason,
  supervisorName,
  retrying,
  onRetry,
  onStartFlagged,
  onClose,
}: GpsUnavailableSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      testID="gps-unavailable-sheet"
      footer={
        <>
          <AppButton
            label={t('gps.retry')}
            icon={Crosshair}
            loading={retrying}
            onPress={onRetry}
            testID="gps-retry"
          />
          <AppButton
            label={t('gps.flag')}
            variant="secondary"
            disabled={retrying}
            onPress={onStartFlagged}
            testID="gps-flag"
          />
          <Footnote>
            {supervisorName ? t('gps.footer', { name: supervisorName }) : t('gps.footerNoSupervisor')}
          </Footnote>
        </>
      }
    >
      <View style={{ gap: theme.space[16] }}>
        <SheetHeading
          icon={LocateOff}
          iconColor="statusWarningText"
          title={t('gps.title')}
          body={reason === 'servicesOff' ? t('gps.bodyServicesOff') : t('gps.body')}
        />
        {reason === 'servicesOff' ? null : (
          <InlineBanner tone="info" icon={Info} title={t('gps.tipTitle')} body={t('gps.tipBody')} />
        )}
      </View>
    </BottomSheet>
  );
}

export interface LocationPermissionSheetProps {
  visible: boolean;
  supervisorName?: string;
  supervisorPhone?: string;
  onOpenSettings: () => void;
  onClose: () => void;
}

/** Permission off (design/screens/location/permission-denied): the three steps and Open Settings. */
export function LocationPermissionSheet({
  visible,
  supervisorName,
  supervisorPhone,
  onOpenSettings,
  onClose,
}: LocationPermissionSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('attendance');
  const steps = [t('permission.step1'), t('permission.step2'), t('permission.step3')];
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      testID="permission-sheet"
      footer={
        <>
          <AppButton
            label={t('permission.openSettings')}
            onPress={onOpenSettings}
            testID="permission-settings"
          />
          <AppButton
            label={t('permission.notNow')}
            variant="secondary"
            onPress={onClose}
            testID="permission-not-now"
          />
          <Footnote>
            {supervisorName && supervisorPhone
              ? t('permission.footer', { name: supervisorName, phone: supervisorPhone })
              : t('permission.footerNoPhone')}
          </Footnote>
        </>
      }
    >
      <View style={{ gap: theme.space[16] }}>
        <SheetHeading
          icon={MapPinOff}
          iconColor="statusDangerText"
          title={t('permission.title')}
          body={t('permission.body')}
        />
        <View
          style={[
            styles.steps,
            {
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.card,
              paddingHorizontal: theme.space[16],
            },
          ]}
        >
          {steps.map((step, index) => (
            <Fragment key={step}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: theme.colors.borderDefault }]} />
              ) : null}
              <View
                style={[
                  styles.step,
                  {
                    gap: theme.space[12],
                    minHeight: theme.size.touchMinimum,
                    paddingVertical: theme.space[8],
                  },
                ]}
              >
                <Text variant="numeralBody" color="textSecondary" style={styles.number}>
                  {String(index + 1)}
                </Text>
                <Text variant="bodyStrong" style={styles.flex}>
                  {step}
                </Text>
              </View>
            </Fragment>
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}

/** Width of the step number column, so the step texts line up. */
const NUMBER_COLUMN = 16;
const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  steps: { borderWidth: 1 },
  step: { flexDirection: 'row', alignItems: 'center' },
  number: { width: NUMBER_COLUMN },
  divider: { height: 1 },
  flex: { flex: 1 },
});
