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
  Icon,
  InlineBanner,
  Logo,
  type BannerTone,
  MAX_CONTENT_WIDTH,
  Text,
  TextField,
} from '@/components';
import { currentLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { BiometricDialog } from './components/BiometricDialog';
import { ForgotPasswordSheet } from './components/ForgotPasswordSheet';
import { LanguageSheet } from './components/LanguageSheet';
import { useSessionStore } from './session';
import { useBiometricUnlock } from './useBiometricUnlock';
import { isValidLogin, useLoginForm, type LoginFieldError } from './useLoginForm';

/** "3 attempts left" appears once 3 or fewer remain (CLAUDE.md, design decisions). */
const MAX_ATTEMPTS_SHOWN = 3;

export interface LoginScreenProps {
  /** `unlock`: a stored session waits for biometrics or the password (design/screens/login/face-id). */
  mode?: 'login' | 'unlock';
}

export function LoginScreen({ mode = 'login' }: LoginScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['auth', 'common', 'errors']);
  const describeError = useErrorMessage();
  const sessionUser = useSessionStore((s) => s.user);
  const unlocking = mode === 'unlock';
  const { control, login, errors, submitting, serverError, clearServerError, submit } = useLoginForm(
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

  /** Banner under the title (design/screens/login/invalid-credentials); errors are red, notes neutral. */
  function loginBanner(): { tone: BannerTone; title: string; body: string } | null {
    if (serverError) {
      switch (serverError.code) {
        case 'AUTH_INVALID_CREDENTIALS': {
          const attempts = serverError.remainingAttempts;
          const attemptsText =
            attempts !== null && attempts <= MAX_ATTEMPTS_SHOWN
              ? ' ' + t('auth:login.attemptsLeft', { count: attempts })
              : '';
          return {
            tone: 'danger',
            title: t('auth:login.invalidTitle'),
            body: t('auth:login.invalidBody') + attemptsText,
          };
        }
        case 'AUTH_ACCOUNT_LOCKED':
          return { tone: 'danger', title: t('auth:login.lockedTitle'), body: describeError(serverError) };
        case 'AUTH_ACCOUNT_DISABLED':
          return { tone: 'danger', title: t('auth:login.disabledTitle'), body: describeError(serverError) };
        case 'AUTH_TEMPORARY_PASSWORD_EXPIRED':
          return {
            tone: 'danger',
            title: t('auth:login.tempExpiredTitle'),
            body: describeError(serverError),
          };
        default:
          return { tone: 'danger', title: t('auth:login.errorTitle'), body: describeError(serverError) };
      }
    }
    if (unlocking && biometric.failed) {
      return { tone: 'danger', title: t('auth:unlock.failedTitle'), body: t('auth:unlock.failed') };
    }
    if (unlocking) return null;
    switch (signedOutReason) {
      case 'expired':
        return { tone: 'danger', title: t('auth:session.expiredTitle'), body: t('auth:session.expired') };
      case 'temporaryPasswordExpired':
        return {
          tone: 'danger',
          title: t('auth:login.tempExpiredTitle'),
          body: t('errors:code.AUTH_TEMPORARY_PASSWORD_EXPIRED'),
        };
      case 'passwordChanged':
        return {
          tone: 'success',
          title: t('auth:session.passwordChangedTitle'),
          body: t('auth:session.passwordChanged'),
        };
      default:
        return null;
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.backgroundApp }]}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + theme.space[8],
              paddingBottom: Math.max(insets.bottom, theme.space[16]),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View
            style={[
              styles.column,
              styles.grow,
              { paddingHorizontal: theme.size.screenMargin, gap: theme.space[16] },
            ]}
          >
            <Pressable
              onPress={() => setLanguageOpen(true)}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel={`${t('common:language.title')}: ${t(`common:language.${currentLanguage()}`)}`}
              testID="login-language"
              style={({ pressed }) => [
                styles.languageButton,
                {
                  minHeight: theme.size.touchMinimum,
                  borderRadius: theme.radius.control,
                  gap: theme.space[8],
                  paddingHorizontal: theme.space[12],
                  borderColor: theme.colors.borderDefault,
                  backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault,
                  opacity: submitting ? 0 : 1,
                },
              ]}
            >
              <Icon icon={Globe} size={theme.size.iconMd} color={theme.colors.textSecondary} />
              <Text variant="labelField">{t(`common:language.${currentLanguage()}`)}</Text>
              <Icon icon={ChevronDown} size={theme.size.iconSm} color={theme.colors.textSecondary} />
            </Pressable>

            <View style={{ gap: theme.space[12], marginTop: theme.space[16] }}>
              <Logo variant={theme.scheme === 'dark' ? 'onBrand' : 'onLight'} size={40} />
              <Text variant="bodyDefault" color="textSecondary">
                {t('auth:tagline')}
              </Text>
            </View>

            <View style={{ gap: theme.space[4], marginTop: theme.space[24] }}>
              <Text variant="headingH1" accessibilityRole="header">
                {t('auth:login.title')}
              </Text>
              <Text variant="bodyDefault" color="textSecondary">
                {t('auth:login.subtitle')}
              </Text>
            </View>

            {banner ? (
              <InlineBanner tone={banner.tone} title={banner.title} body={banner.body} testID="login-error" />
            ) : null}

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
              style={{ marginTop: theme.space[8] }}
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

            <View style={styles.grow} />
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
              <View style={{ gap: theme.space[4] }}>
                <AppButton
                  label={t('auth:login.forgotPassword')}
                  variant="ghost"
                  onPress={() => setForgotOpen(true)}
                  testID="login-forgot"
                />
                <Text variant="labelCaption" color="textTertiary" align="center">
                  {t('auth:login.accountsNote')}
                </Text>
              </View>
            )}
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
      <ForgotPasswordSheet
        visible={forgotOpen}
        onClose={() => setForgotOpen(false)}
        defaultLogin={isValidLogin(login) ? login.trim() : ''}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  languageButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', borderWidth: 1 },
  grow: { flexGrow: 1 },
});
