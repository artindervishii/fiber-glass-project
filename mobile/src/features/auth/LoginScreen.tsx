import { StatusBar } from 'expo-status-bar';
import { ChevronDown, Fingerprint, Globe, Lock, ScanFace, User } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  BottomSheet,
  Icon,
  InlineBanner,
  Logo,
  MAX_CONTENT_WIDTH,
  Text,
  TextField,
} from '@/components';
import { currentLanguage } from '@/i18n';
import { useTheme, withAlpha } from '@/theme';

import { BiometricDialog } from './components/BiometricDialog';
import { LanguageSheet } from './components/LanguageSheet';
import { LoginStrands } from './components/LoginStrands';
import { useSessionStore } from './session';
import { useBiometricUnlock } from './useBiometricUnlock';
import { useLoginForm, type LoginFieldError } from './useLoginForm';

const CHIP_BORDER_ALPHA = 0.28;
const CHIP_RADIUS = 10;
/** "3 attempts left" appears once 3 or fewer remain (CLAUDE.md, design decisions). */
const MAX_ATTEMPTS_SHOWN = 3;

export interface LoginScreenProps {
  /** `unlock`: a stored session waits for biometrics or the password (design/screens/login/face-id). */
  mode?: 'login' | 'unlock';
}

export function LoginScreen({ mode = 'login' }: LoginScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['auth', 'common']);
  const describeError = useErrorMessage();
  const sessionUser = useSessionStore((s) => s.user);
  const unlocking = mode === 'unlock';
  const { control, errors, submitting, serverError, clearServerError, submit } = useLoginForm(
    unlocking ? (sessionUser?.employeeNumber ?? '') : '',
  );
  const biometric = useBiometricUnlock(unlocking);
  const signedOutReason = useSessionStore((s) => s.signedOutReason);
  const who = sessionUser
    ? sessionUser.employeeNumber
      ? `${sessionUser.displayName} (${sessionUser.employeeNumber})`
      : sessionUser.displayName
    : '';
  const [languageOpen, setLanguageOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const fieldError = (key: LoginFieldError | undefined) => (key ? t(`auth:validation.${key}`) : undefined);
  const banner = loginBanner();
  const invalidCredentials = serverError?.code === 'AUTH_INVALID_CREDENTIALS';

  /** Error banner shown in place of the title (design/screens/login/invalid-credentials). */
  function loginBanner(): { title: string; body: string } | null {
    if (serverError) {
      switch (serverError.code) {
        case 'AUTH_INVALID_CREDENTIALS': {
          const attempts = serverError.remainingAttempts;
          const attemptsText =
            attempts !== null && attempts <= MAX_ATTEMPTS_SHOWN
              ? ' ' + t('auth:login.attemptsLeft', { count: attempts })
              : '';
          return { title: t('auth:login.invalidTitle'), body: t('auth:login.invalidBody') + attemptsText };
        }
        case 'AUTH_ACCOUNT_LOCKED':
          return { title: t('auth:login.lockedTitle'), body: describeError(serverError) };
        case 'AUTH_ACCOUNT_DISABLED':
          return { title: t('auth:login.disabledTitle'), body: describeError(serverError) };
        default:
          return { title: t('auth:login.errorTitle'), body: describeError(serverError) };
      }
    }
    if (unlocking && biometric.failed) {
      return { title: t('auth:unlock.failedTitle'), body: t('auth:unlock.failed') };
    }
    if (!unlocking && signedOutReason === 'expired') {
      return { title: t('auth:session.expiredTitle'), body: t('auth:session.expired') };
    }
    return null;
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.surfaceBrand }]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View
            style={[
              styles.header,
              { paddingTop: insets.top + theme.space[6], paddingBottom: theme.space[48] + theme.space[16] },
            ]}
          >
            <LoginStrands />
            <View style={[styles.column, { paddingHorizontal: theme.space[16] }]}>
              <Pressable
                onPress={() => setLanguageOpen(true)}
                disabled={submitting}
                accessibilityRole="button"
                accessibilityLabel={`${t('common:language.title')}: ${t(`common:language.${currentLanguage()}`)}`}
                testID="login-language"
                style={({ pressed }) => [
                  styles.languageChip,
                  {
                    minHeight: theme.size.touchMinimum - theme.space[4],
                    borderRadius: CHIP_RADIUS,
                    gap: theme.space[8],
                    paddingHorizontal: theme.space[12],
                    borderColor: withAlpha(theme.colors.textOnBrand.slice(0, 7), CHIP_BORDER_ALPHA),
                    backgroundColor: pressed ? theme.colors.overlayOnBrandChip : undefined,
                    opacity: submitting ? 0 : 1,
                  },
                ]}
              >
                <Icon icon={Globe} size={20} color={theme.colors.textOnBrand} />
                <Text variant="labelField" color="textOnBrand">
                  {t(`common:language.${currentLanguage()}`)}
                </Text>
                <Icon icon={ChevronDown} size={16} color={theme.colors.textOnBrand} />
              </Pressable>
            </View>
            <View
              style={[
                styles.column,
                {
                  paddingHorizontal: theme.space[24],
                  marginTop: theme.space[24] + theme.space[4],
                  gap: theme.space[16],
                },
              ]}
            >
              <Logo variant="onBrand" size={44} />
              <Text variant="bodyMedium" color="textOnBrandMuted">
                {t('auth:tagline')}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.form,
              {
                backgroundColor: theme.colors.backgroundApp,
                borderTopLeftRadius: theme.radius.sheet,
                borderTopRightRadius: theme.radius.sheet,
                paddingTop: theme.space[24] + theme.space[2],
                paddingBottom: Math.max(insets.bottom, theme.space[16]),
              },
            ]}
          >
            <View
              style={[
                styles.column,
                styles.grow,
                { paddingHorizontal: theme.space[24], gap: theme.space[16] },
              ]}
            >
              {banner ? (
                <InlineBanner tone="danger" title={banner.title} body={banner.body} testID="login-error" />
              ) : (
                <View style={{ gap: theme.space[4], marginBottom: theme.space[6] }}>
                  <Text variant="headingH1" accessibilityRole="header">
                    {t('auth:login.title')}
                  </Text>
                  <Text variant="bodyDefault" color="textSecondary">
                    {t('auth:login.subtitle')}
                  </Text>
                </View>
              )}

              <Controller
                control={control}
                name="login"
                render={({ field }) => (
                  <TextField
                    label={t('auth:login.loginLabel')}
                    placeholder={t('auth:login.loginPlaceholder')}
                    leftIcon={User}
                    value={field.value}
                    onChangeText={(text) => {
                      clearServerError();
                      field.onChange(text);
                    }}
                    onBlur={field.onBlur}
                    error={fieldError(errors.login?.message as LoginFieldError | undefined)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    textContentType="username"
                    keyboardType="email-address"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    disabled={submitting}
                    testID="login-id"
                  />
                )}
              />
              <Controller
                control={control}
                name="password"
                render={({ field }) => (
                  <TextField
                    ref={passwordRef}
                    label={t('auth:login.passwordLabel')}
                    placeholder={t('auth:login.passwordPlaceholder')}
                    leftIcon={Lock}
                    secure
                    value={field.value}
                    onChangeText={(text) => {
                      clearServerError();
                      field.onChange(text);
                    }}
                    onBlur={field.onBlur}
                    error={fieldError(errors.password?.message as LoginFieldError | undefined)}
                    invalid={invalidCredentials}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    textContentType="password"
                    returnKeyType="go"
                    onSubmitEditing={() => void submit()}
                    disabled={submitting}
                    testID="login-password"
                  />
                )}
              />

              <AppButton
                label={t('auth:login.submit')}
                loadingLabel={t('auth:login.signingIn')}
                loading={submitting}
                onPress={() => submit()}
                style={{ marginTop: theme.space[6] }}
                testID="login-submit"
              />
              {unlocking && biometric.kind !== 'none' ? (
                <AppButton
                  label={biometric.kind === 'face' ? t('auth:login.faceId') : t('auth:login.fingerprint')}
                  icon={biometric.kind === 'face' ? ScanFace : Fingerprint}
                  variant="secondary"
                  disabled={submitting}
                  onPress={biometric.start}
                  testID="login-biometric"
                />
              ) : null}

              <View style={styles.spacer} />
              {submitting ? (
                <Text
                  variant="labelCaption"
                  color="textTertiary"
                  align="center"
                  accessibilityLiveRegion="polite"
                >
                  {t('auth:login.checking')}
                </Text>
              ) : (
                <View style={{ gap: theme.space[2] }}>
                  <AppButton
                    label={t('auth:login.forgotPassword')}
                    variant="text"
                    size="compact"
                    onPress={() => setForgotOpen(true)}
                    testID="login-forgot"
                  />
                  <Text variant="labelCaption" color="textTertiary" align="center">
                    {t('auth:login.accountsNote')}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <LanguageSheet visible={languageOpen} onClose={() => setLanguageOpen(false)} />
      <BiometricDialog
        visible={unlocking && biometric.prompting && Platform.OS === 'ios'}
        kind={biometric.kind}
        who={who}
        onUsePassword={() => {
          biometric.cancel();
          passwordRef.current?.focus();
        }}
        onCancel={biometric.cancel}
      />
      <BottomSheet
        visible={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title={t('auth:forgot.title')}
        footer={<AppButton label={t('auth:forgot.done')} onPress={() => setForgotOpen(false)} />}
        testID="forgot-sheet"
      >
        <Text variant="bodyDefault" color="textSecondary">
          {t('auth:forgot.body')}
        </Text>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  header: { overflow: 'hidden' },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  languageChip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', borderWidth: 1 },
  form: { flexGrow: 1 },
  grow: { flexGrow: 1 },
  spacer: { flexGrow: 1 },
});
