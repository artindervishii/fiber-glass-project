import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View, type TextInput } from 'react-native';
import { z } from 'zod';

import { api, errorMessage, fieldErrorMessage, toApiError, unwrap, type ApiError } from '@/api';
import { AppButton, haptics, InlineBanner, Screen, ScreenHeader, Text, TextField } from '@/components';
import { useTheme } from '@/theme';

import { completePasswordChange, signOut } from './session';

/** Client-side minimum; the server enforces the real password policy and answers with field errors. */
export const MIN_PASSWORD_LENGTH = 8;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'currentRequired'),
    newPassword: z.string().min(MIN_PASSWORD_LENGTH, 'tooShort'),
    repeatPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.repeatPassword, { path: ['repeatPassword'], message: 'mismatch' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'sameAsCurrent' });

type Values = z.infer<typeof changePasswordSchema>;
type ValidationKey = 'currentRequired' | 'tooShort' | 'mismatch' | 'sameAsCurrent';

/** Forced password change after an administrator reset (not drawn in the design; built from its parts). */
export function ChangePasswordScreen() {
  const theme = useTheme();
  const { t } = useTranslation('auth');
  const { t: tErrors } = useTranslation('errors');
  const [serverError, setServerError] = useState<ApiError | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);

  const message = (key: string | undefined) =>
    key ? t(`changePassword.validation.${key as ValidationKey}`, { min: MIN_PASSWORD_LENGTH }) : undefined;
  const serverFieldError = (field: 'currentPassword' | 'newPassword') => {
    const match = serverError?.fieldErrors.find((f) => f.field === field);
    if (!match) return undefined;
    if (field === 'currentPassword' && match.code === 'INVALID')
      return t('changePassword.validation.currentWrong');
    if (field === 'newPassword' && match.code === 'NOT_ALLOWED')
      return t('changePassword.validation.sameAsCurrent');
    return fieldErrorMessage(match.code, tErrors);
  };

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setServerError(null);
    try {
      await unwrap(api.POST('/api/v1/auth/password', { body: { currentPassword, newPassword } }));
      haptics.success();
      await completePasswordChange();
    } catch (error) {
      setServerError(toApiError(error));
      haptics.warning();
    }
  });

  const fields = [
    { name: 'currentPassword', label: t('changePassword.current'), autoComplete: 'current-password' },
    { name: 'newPassword', label: t('changePassword.next'), autoComplete: 'new-password' },
    { name: 'repeatPassword', label: t('changePassword.repeat'), autoComplete: 'new-password' },
  ] as const;

  return (
    <Screen
      header={<ScreenHeader title={t('changePassword.title')} />}
      footerMode="pinned"
      footer={
        <>
          <AppButton
            label={t('changePassword.submit')}
            loadingLabel={t('changePassword.saving')}
            loading={isSubmitting}
            onPress={() => submit()}
            testID="change-password-submit"
          />
          <AppButton
            label={t('changePassword.signOut')}
            variant="text"
            size="compact"
            onPress={() => signOut()}
          />
        </>
      }
    >
      <Text variant="bodyDefault" color="textSecondary">
        {t('changePassword.subtitle')}
      </Text>
      {serverError && serverError.fieldErrors.length === 0 ? (
        <InlineBanner tone="danger" title={errorMessage(serverError, tErrors)} />
      ) : null}
      <View style={{ gap: theme.space[16] }}>
        {fields.map((f, index) => (
          <Controller
            key={f.name}
            control={form.control}
            name={f.name}
            render={({ field }) => (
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
                  if (serverError) setServerError(null);
                  field.onChange(text);
                }}
                onBlur={field.onBlur}
                autoComplete={f.autoComplete}
                autoCapitalize="none"
                autoCorrect={false}
                helper={
                  f.name === 'newPassword'
                    ? t('changePassword.hint', { min: MIN_PASSWORD_LENGTH })
                    : undefined
                }
                error={
                  message(errors[f.name]?.message) ??
                  (f.name === 'repeatPassword' ? undefined : serverFieldError(f.name))
                }
                testID={`change-password-${f.name}`}
              />
            )}
          />
        ))}
      </View>
    </Screen>
  );
}
