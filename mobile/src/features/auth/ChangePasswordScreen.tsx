import { useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { BackHandler, View, type TextInput } from 'react-native';

import { errorMessage, fieldErrorMessage } from '@/api';
import {
  AppButton,
  InlineBanner,
  KEEP_IN_VIEW_END,
  Screen,
  ScreenHeader,
  showToast,
  Text,
  TextField,
  useKeepFocusedInView,
  useKeyboard,
} from '@/components';
import { useTheme } from '@/theme';

import { signOut } from './session';
import {
  useChangePasswordForm,
  type ChangePasswordField,
  type ChangePasswordMode,
  type PasswordMessageKey,
} from './useChangePasswordForm';

/** Keys whose wording differs when the person changes their own (not a temporary) password. */
const VOLUNTARY_WORDING = new Set<PasswordMessageKey>(['currentRequired', 'currentWrong', 'sameAsCurrent']);

export interface ChangePasswordScreenProps {
  mode?: ChangePasswordMode;
}

/**
 * Change password (not drawn in the design; built from its parts).
 * - `forced`: after a temporary password or an administrator's reset. Only "Log out instead" leaves; the
 *   Android back button does nothing.
 * - `voluntary`: Profile › Change password. Other sessions end; this one stays.
 * The buttons follow the fields, so the focused field and "Save" stay together above the keyboard.
 */
export function ChangePasswordScreen({ mode = 'forced' }: ChangePasswordScreenProps) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('auth');
  const { t: tErrors } = useTranslation('errors');
  const voluntary = mode === 'voluntary';
  const {
    control,
    errors,
    submitting,
    rules,
    serverError,
    clearServerError,
    serverFieldError,
    submit,
    confirmPending,
    confirming,
    retryConfirm,
  } = useChangePasswordForm(mode, () => {
    showToast({ tone: 'success', message: t('changePassword.voluntary.done') });
    router.back();
  });
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const keyboard = useKeyboard();
  const keep = useKeepFocusedInView({ ready: keyboard.shown, margin: theme.space[8] });

  useEffect(() => {
    if (voluntary) return undefined;
    // The forced change can only be left by changing the password or logging out.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [voluntary]);

  const message = (key: PasswordMessageKey) =>
    voluntary && VOLUNTARY_WORDING.has(key)
      ? t(`changePassword.voluntary.${key as 'currentRequired' | 'currentWrong' | 'sameAsCurrent'}`)
      : t(`changePassword.validation.${key}`, { min: rules.minLength, max: rules.maxLength });

  const fieldError = (name: ChangePasswordField): string | undefined => {
    const client = errors[name]?.message;
    if (client) return message(client as PasswordMessageKey);
    if (name === 'repeatPassword') return undefined;
    const server = serverFieldError(name);
    if (!server) return undefined;
    return server.key ? message(server.key) : fieldErrorMessage(server.code, tErrors);
  };

  const fields = [
    {
      name: 'currentPassword',
      label: voluntary ? t('changePassword.voluntary.current') : t('changePassword.current'),
      autoComplete: 'current-password',
    },
    { name: 'newPassword', label: t('changePassword.next'), autoComplete: 'new-password' },
    { name: 'repeatPassword', label: t('changePassword.repeat'), autoComplete: 'new-password' },
  ] as const;

  const header = voluntary ? (
    <ScreenHeader title={t('changePassword.voluntary.title')} onBack={() => router.back()} />
  ) : (
    <ScreenHeader title={t('changePassword.title')} />
  );

  if (confirmPending) {
    // The new password is saved; only renewing the session is left.
    return (
      <Screen
        header={header}
        footerMode="pinned"
        footer={
          <>
            <AppButton
              label={t('changePassword.continue')}
              loading={confirming}
              onPress={() => void retryConfirm()}
              testID="change-password-continue"
            />
            <AppButton
              label={t('changePassword.signOut')}
              variant="text"
              size="compact"
              disabled={confirming}
              onPress={() => void signOut()}
            />
          </>
        }
      >
        <InlineBanner
          tone="offline"
          title={t('changePassword.pendingTitle')}
          body={t('changePassword.pendingBody')}
          testID="change-password-pending"
        />
      </Screen>
    );
  }

  const bannerError = serverError && serverError.fieldErrors.length === 0 ? serverError : null;

  return (
    <Screen
      header={header}
      scrollRef={keep.scrollRef}
      onScroll={keep.onScroll}
      footer={
        <View ref={keep.anchor(KEEP_IN_VIEW_END)} collapsable={false} style={{ gap: theme.space[12] }}>
          <AppButton
            label={t('changePassword.submit')}
            loadingLabel={confirming ? t('changePassword.continuing') : t('changePassword.saving')}
            loading={submitting || confirming}
            onPress={() => void submit()}
            testID="change-password-submit"
          />
          {voluntary ? null : (
            <AppButton
              label={t('changePassword.signOut')}
              variant="text"
              size="compact"
              disabled={submitting}
              onPress={() => void signOut()}
              testID="change-password-sign-out"
            />
          )}
        </View>
      }
    >
      <Text variant="bodyDefault" color="textSecondary">
        {voluntary ? t('changePassword.voluntary.subtitle') : t('changePassword.subtitle')}
      </Text>
      {bannerError ? (
        <InlineBanner
          tone="danger"
          title={t('changePassword.errorTitle')}
          body={errorMessage(bannerError, tErrors)}
          testID="change-password-error"
        />
      ) : null}
      <View style={{ gap: theme.space[16] }}>
        {fields.map((f, index) => (
          <Controller
            key={f.name}
            control={control}
            name={f.name}
            render={({ field }) => (
              <View ref={keep.anchor(f.name)} collapsable={false}>
                <TextField
                  ref={(input) => {
                    inputs.current[index] = input;
                  }}
                  returnKeyType={index < fields.length - 1 ? 'next' : 'go'}
                  submitBehavior={index < fields.length - 1 ? 'submit' : 'blurAndSubmit'}
                  onSubmitEditing={() =>
                    index < fields.length - 1 ? inputs.current[index + 1]?.focus() : void submit()
                  }
                  label={f.label}
                  leftIcon={Lock}
                  secure
                  value={field.value}
                  onChangeText={(text) => {
                    if (serverError) clearServerError();
                    field.onChange(text);
                  }}
                  onFocus={() => keep.focus(f.name)}
                  onBlur={() => {
                    keep.blur(f.name);
                    field.onBlur();
                  }}
                  autoComplete={f.autoComplete}
                  autoCapitalize="none"
                  autoCorrect={false}
                  disabled={submitting || confirming}
                  helper={
                    f.name === 'newPassword'
                      ? t('changePassword.hint', { min: rules.minLength, max: rules.maxLength })
                      : undefined
                  }
                  error={fieldError(f.name)}
                  testID={`change-password-${f.name}`}
                />
              </View>
            )}
          />
        ))}
      </View>
    </Screen>
  );
}
