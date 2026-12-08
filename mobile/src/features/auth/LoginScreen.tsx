import { StatusBar } from 'expo-status-bar';
import { ChevronDown, Fingerprint, Globe, Lock, ScanFace, User } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type TextInput,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  Icon,
  InlineBanner,
  KEEP_IN_VIEW_END,
  Logo,
  type BannerTone,
  MAX_CONTENT_WIDTH,
  Text,
  TextField,
  useKeepFocusedInView,
  useKeyboard,
} from '@/components';
import { SIGN_IN_LOGO_SIZE, SplashReveal, SplashTarget, useSplashFinished } from '@/features/splash';
import { currentLanguage } from '@/i18n';
import { MOTION_CURVE, useTheme } from '@/theme';

import { BiometricDialog } from './components/BiometricDialog';
import { ForgotPasswordSheet } from './components/ForgotPasswordSheet';
import { LanguageSheet } from './components/LanguageSheet';
import { SignInStrands } from './components/SignInStrands';
import { useSessionStore } from './session';
import { useBiometricUnlock } from './useBiometricUnlock';
import { isValidLogin, useLoginForm, type LoginFieldError } from './useLoginForm';

/** "3 attempts left" appears once 3 or fewer remain (CLAUDE.md, design decisions). */
const MAX_ATTEMPTS_SHOWN = 3;
/** The logo and tagline fold away while the keyboard is open (Visual direction: 150–200 ms). */
export const LOGIN_COMPACT_MS = 180;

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
  // The start splash hands off to this screen; the biometric prompt and status bar wait until it has left.
  const splashFinished = useSplashFinished();
  const biometric = useBiometricUnlock(unlocking, splashFinished);
  const signedOutReason = useSessionStore((s) => s.signedOutReason);
  const who = sessionUser
    ? sessionUser.employeeNumber
      ? `${sessionUser.displayName} (${sessionUser.employeeNumber})`
      : sessionUser.displayName
    : '';
  const [languageOpen, setLanguageOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const keyboard = useKeyboard();
  const reduceMotion = useReducedMotion();

  // While the keyboard is open the logo and tagline fold away, so the fields, "Sign in" and "Forgot password?"
  // fit above it. `compact` runs 0 → 1; the block is brought into view once the fold has finished.
  const compact = useSharedValue(keyboard.visible ? 1 : 0);
  const heroHeight = useSharedValue(0);
  const [folded, setFolded] = useState(keyboard.visible);
  const keep = useKeepFocusedInView({
    ready: keyboard.shown && folded,
    topInset: insets.top,
    margin: theme.space[8],
  });
  const { scrollRef } = keep;

  useEffect(() => {
    const target = keyboard.visible ? 1 : 0;
    compact.set(
      withTiming(
        target,
        { duration: reduceMotion ? 0 : LOGIN_COMPACT_MS, easing: Easing.bezier(...MOTION_CURVE) },
        (done) => {
          if (done) runOnJS(setFolded)(target === 1);
        },
      ),
    );
    // Back to the resting layout as the keyboard closes.
    if (!keyboard.visible) scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
  }, [keyboard.visible, reduceMotion, compact, scrollRef]);

  const gap = theme.space[16];
  const submitMargin = theme.space[8];
  const heroStyle = useAnimatedStyle(() => {
    const folding = compact.value;
    return {
      opacity: 1 - folding,
      // Folded, the hero also gives back one of the column gaps around it.
      marginTop: gap - 2 * gap * folding,
      // Open, it takes its natural height (the tagline's length follows the language).
      height: folding === 0 || heroHeight.value === 0 ? 'auto' : heroHeight.value * (1 - folding),
    };
  });
  const submitStyle = useAnimatedStyle(() => ({ marginTop: submitMargin * (1 - compact.value) }));

  // The fibre strands sit behind the logo and tagline, from the open layout: the logo's top and the form's top
  // in the column. While the hero folds they fade out where they are.
  const { width: windowWidth } = useWindowDimensions();
  const [strandAnchors, setStrandAnchors] = useState({ logo: -1, form: -1 });
  const anchorStrands = (key: 'logo' | 'form') => (event: LayoutChangeEvent) => {
    if (keyboard.visible || compact.get() !== 0) return;
    const { y } = event.nativeEvent.layout;
    setStrandAnchors((anchors) => (anchors[key] === y ? anchors : { ...anchors, [key]: y }));
  };
  const strandFade = useAnimatedStyle(() => ({ opacity: 1 - compact.value }));
  const columnTop = insets.top + theme.space[8];
  const strandsPlaced = strandAnchors.logo >= 0 && strandAnchors.form > strandAnchors.logo;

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
      {splashFinished ? <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} /> : null}
      {/* keyboardVerticalOffset 0: this screen has no navigation header, so the view starts at the window's top. */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0} style={styles.root}>
        <ScrollView
          ref={scrollRef}
          onScroll={keep.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + theme.space[8],
              // The keyboard covers the navigation bar, so its inset isn't needed then.
              paddingBottom: keyboard.visible ? theme.space[16] : Math.max(insets.bottom, theme.space[16]),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {strandsPlaced ? (
            <SplashReveal track="signInHeader" pointerEvents="none" style={styles.strands}>
              <Animated.View style={strandFade}>
                <SignInStrands
                  width={windowWidth}
                  logoTop={columnTop + strandAnchors.logo}
                  bottom={columnTop + strandAnchors.form}
                />
              </Animated.View>
            </SplashReveal>
          ) : null}
          <View style={[styles.column, styles.grow, { paddingHorizontal: theme.size.screenMargin, gap }]}>
            <SplashReveal track="signInHeader" style={styles.languageSlot}>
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
            </SplashReveal>

            <Animated.View
              style={[styles.hero, heroStyle]}
              accessibilityElementsHidden={keyboard.visible}
              importantForAccessibility={keyboard.visible ? 'no-hide-descendants' : 'auto'}
              onLayout={anchorStrands('logo')}
              testID="login-hero"
            >
              <View
                style={{ gap: theme.space[12] }}
                onLayout={(event) => {
                  // Only the open hero has its natural height; folding, its box squeezes the content.
                  const { height } = event.nativeEvent.layout;
                  if (height > 0 && (compact.get() === 0 || heroHeight.get() === 0)) heroHeight.set(height);
                }}
              >
                <SplashTarget id="signInLogo" style={styles.logo}>
                  <Logo variant={theme.scheme === 'dark' ? 'onBrand' : 'onLight'} size={SIGN_IN_LOGO_SIZE} />
                </SplashTarget>
                <SplashReveal track="signInHeader">
                  <Text variant="bodyDefault" color="textSecondary">
                    {t('auth:tagline')}
                  </Text>
                </SplashReveal>
              </View>
            </Animated.View>

            <SplashReveal
              track="signInContent"
              style={[styles.grow, { gap }]}
              onLayout={anchorStrands('form')}
              testID="login-form"
            >
              <View style={{ gap: theme.space[4], marginTop: theme.space[24] }}>
                <Text variant="headingH1" accessibilityRole="header">
                  {t('auth:login.title')}
                </Text>
                <Text variant="bodyDefault" color="textSecondary">
                  {t('auth:login.subtitle')}
                </Text>
              </View>

              {banner ? (
                <InlineBanner
                  tone={banner.tone}
                  title={banner.title}
                  body={banner.body}
                  testID="login-error"
                />
              ) : null}

              <View ref={keep.anchor('login')} collapsable={false}>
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
                      onFocus={() => keep.focus('login')}
                      onBlur={() => {
                        keep.blur('login');
                        field.onBlur();
                      }}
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
              </View>
              <View ref={keep.anchor('password')} collapsable={false}>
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
                      onFocus={() => keep.focus('password')}
                      onBlur={() => {
                        keep.blur('password');
                        field.onBlur();
                      }}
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
              </View>

              <Animated.View style={submitStyle}>
                <AppButton
                  label={t('auth:login.submit')}
                  loadingLabel={t('auth:login.signingIn')}
                  loading={submitting}
                  onPress={() => {
                    // The result (a banner at the top, or "Checking…") shows with the keyboard closed.
                    Keyboard.dismiss();
                    void submit();
                  }}
                  testID="login-submit"
                />
              </Animated.View>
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

              {submitting ? (
                <Text
                  variant="labelCaption"
                  color="textTertiary"
                  align="center"
                  accessibilityLiveRegion="polite"
                  style={styles.bottom}
                >
                  {t('auth:login.checking')}
                </Text>
              ) : (
                <View style={[styles.bottom, { gap: theme.space[4] }]}>
                  <View ref={keep.anchor(KEEP_IN_VIEW_END)} collapsable={false}>
                    <AppButton
                      label={t('auth:login.forgotPassword')}
                      variant="ghost"
                      onPress={() => {
                        Keyboard.dismiss();
                        setForgotOpen(true);
                      }}
                      testID="login-forgot"
                    />
                  </View>
                  <Text variant="labelCaption" color="textTertiary" align="center">
                    {t('auth:login.accountsNote')}
                  </Text>
                </View>
              )}
            </SplashReveal>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {/* The form scrolls up above the keyboard; it passes behind the status bar instead of through its icons. */}
      <View
        pointerEvents="none"
        style={[styles.statusBar, { height: insets.top, backgroundColor: theme.colors.backgroundApp }]}
      />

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
  languageSlot: { alignSelf: 'flex-end' },
  languageButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', borderWidth: 1 },
  logo: { alignSelf: 'flex-start' },
  grow: { flexGrow: 1 },
  hero: { overflow: 'hidden' },
  strands: { position: 'absolute', top: 0, left: 0 },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Spare height goes above the bottom block, so it rests at the bottom of a tall screen.
  bottom: { marginTop: 'auto' },
});
