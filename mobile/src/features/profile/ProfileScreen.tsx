import { useRouter } from 'expo-router';
import {
  Bell,
  BuildingComplex,
  CircleQuestionMark,
  Clock,
  Fingerprint,
  Globe,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  ScanFace,
  Sun,
  User,
  Users,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  ConfirmDialog,
  InlineBanner,
  ListGroup,
  Screen,
  ScreenHeader,
  SettingsRow,
} from '@/components';
import { rememberEmployeeNumber, signOut, useCurrentUser, useLogoutWarnings } from '@/features/auth';
import { ProfileWorkSection } from '@/features/qualifications/ProfileWorkSection';
import { currentLanguage } from '@/i18n';
import { formatDuration, formatWorkDays } from '@/i18n/format';
import { useTheme, useThemePreferenceStore } from '@/theme';

import { useMyProfile } from './api';
import { appVersionLabel } from './appInfo';
import { InfoRow } from './components/InfoRow';
import { ProfileCard } from './components/ProfileCard';
import { useBiometricSetting } from './useBiometricSetting';

/** Profile tab (design/screens/profile/profile and settings-scrolled). Company data is read-only. */
export function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation(['profile', 'common']);
  const describeError = useErrorMessage();
  const user = useCurrentUser();
  const { data: profile, isLoading, error, refetch, isRefetching } = useMyProfile();
  const themePreference = useThemePreferenceStore((s) => s.preference);
  const biometric = useBiometricSetting();
  const logoutWarnings = useLogoutWarnings();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (profile?.employeeNumber) rememberEmployeeNumber(profile.employeeNumber);
  }, [profile?.employeeNumber]);

  const loading = isLoading && !profile;
  const notAssigned = t('profile:employment.notAssigned');
  const company = profile
    ? [profile.company.name, profile.company.city].filter(Boolean).join(' · ')
    : undefined;
  const contracted = profile
    ? t('profile:employment.contractedValue', {
        hours: formatDuration(profile.contractedWeeklyMinutes),
        days: formatWorkDays(profile.contractedWorkDays),
      })
    : undefined;

  const logOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      setConfirmOpen(false);
    }
  };

  return (
    <Screen edges={['top']} header={<ScreenHeader title={t('profile:title')} />} headerDividerOnScroll>
      <ProfileCard
        name={profile?.displayName ?? user?.displayName ?? ''}
        jobTitle={profile?.jobTitle}
        employeeNumber={profile?.employeeNumber ?? user?.employeeNumber}
        loading={loading}
      />

      {error && !profile ? (
        <InlineBanner
          tone="danger"
          title={t('profile:loadFailed')}
          body={describeError(error)}
          action={{ label: t('common:actions.retry'), onPress: () => void refetch() }}
        />
      ) : null}

      <ListGroup title={t('profile:sections.employment')}>
        <InfoRow
          icon={Users}
          label={t('profile:employment.team')}
          value={profile ? (profile.team?.name ?? notAssigned) : undefined}
          loading={loading || isRefetching}
        />
        <InfoRow
          icon={User}
          label={t('profile:employment.supervisor')}
          value={profile ? (profile.supervisor?.name ?? notAssigned) : undefined}
          loading={loading}
        />
        <InfoRow
          icon={BuildingComplex}
          label={t('profile:employment.company')}
          value={company}
          loading={loading}
        />
        <InfoRow
          icon={Clock}
          label={t('profile:employment.contractedHours')}
          value={contracted}
          loading={loading}
        />
      </ListGroup>

      <ProfileWorkSection />

      <ListGroup title={t('profile:sections.settings')}>
        <SettingsRow
          icon={Globe}
          label={t('profile:settings.language')}
          value={t(`common:language.${currentLanguage()}`)}
          onPress={() => router.push('/profile/language')}
          testID="profile-language"
        />
        <SettingsRow
          icon={theme.scheme === 'dark' ? Moon : Sun}
          label={t('profile:settings.appearance')}
          value={t(`common:appearance.${themePreference}`)}
          onPress={() => router.push('/profile/appearance')}
          testID="profile-appearance"
        />
        <SettingsRow
          icon={Bell}
          label={t('profile:settings.notifications')}
          onPress={() => router.push('/profile/notifications')}
          testID="profile-notifications"
        />
        {biometric.available ? (
          <SettingsRow
            icon={biometric.kind === 'face' ? ScanFace : Fingerprint}
            label={
              biometric.kind === 'face'
                ? t('profile:settings.biometricFace')
                : t('profile:settings.biometricFingerprint')
            }
            caption={biometric.enabled ? t('profile:settings.on') : t('profile:settings.off')}
            control="toggle"
            toggleValue={biometric.enabled}
            onToggle={(next) => void biometric.setEnabled(next)}
            testID="profile-biometric"
          />
        ) : null}
        <SettingsRow
          icon={KeyRound}
          label={t('profile:settings.password')}
          onPress={() => router.push('/profile/password')}
          testID="profile-password"
        />
      </ListGroup>

      <ListGroup title={t('profile:sections.support')}>
        <SettingsRow
          icon={CircleQuestionMark}
          label={t('profile:support.help')}
          onPress={() => router.push('/profile/help')}
          testID="profile-help"
        />
        <SettingsRow
          icon={Lock}
          label={t('profile:support.privacy')}
          onPress={() => router.push('/profile/privacy')}
          testID="profile-privacy"
        />
        <SettingsRow
          icon={Info}
          label={t('profile:support.version')}
          value={appVersionLabel()}
          control="none"
        />
      </ListGroup>

      <AppButton
        label={t('profile:logout.action')}
        icon={LogOut}
        variant="destructive-outline"
        onPress={() => setConfirmOpen(true)}
        testID="profile-logout"
      />

      <ConfirmDialog
        visible={confirmOpen}
        title={t('profile:logout.title')}
        body={t('profile:logout.body')}
        confirmLabel={t('profile:logout.confirm')}
        cancelLabel={t('profile:logout.cancel')}
        onConfirm={logOut}
        onCancel={() => setConfirmOpen(false)}
        confirming={signingOut}
        testID="logout-dialog"
      >
        {logoutWarnings.length > 0
          ? logoutWarnings.map((warning) => <InlineBanner key={warning} tone="warning" title={warning} />)
          : null}
      </ConfirmDialog>
    </Screen>
  );
}
