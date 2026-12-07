import { User } from 'lucide-react-native';
import { useEffect } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useErrorMessage } from '@/api';
import { AppButton, BottomSheet, InlineBanner, Text, TextField } from '@/components';
import { useTheme } from '@/theme';

import { usePasswordPolicy } from '../passwordApi';
import { useForgotPassword, type ForgotFieldError } from '../useForgotPassword';

export interface ForgotPasswordSheetProps {
  visible: boolean;
  onClose: () => void;
  /** What the sign-in field holds when the sheet opens (empty when it isn't a valid ID or email). */
  defaultLogin: string;
}

/**
 * "Forgot password?" (not drawn in the design; built from the sheet, field and buttons). The emailed link
 * opens the dashboard's reset page in the phone's browser; the app has no deep links.
 */
export function ForgotPasswordSheet({ visible, onClose, defaultLogin }: ForgotPasswordSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('auth');
  const describeError = useErrorMessage();
  const { control, errors, submitting, stage, serverError, clearServerError, start, submit } =
    useForgotPassword();
  // Only for the link's validity in the "sent" step; not fetched while the sheet is closed.
  const policy = usePasswordPolicy({ enabled: visible });
  const minutes = policy.data?.resetLinkValidMinutes;

  useEffect(() => {
    // Each opening starts over; the sign-in field can't change while the sheet covers it.
    if (visible) start(defaultLogin);
  }, [visible, defaultLogin, start]);

  const close = () => {
    if (!submitting) onClose();
  };
  const loginError = errors.login?.message as ForgotFieldError | undefined;
  const rateLimited = serverError?.code === 'RATE_LIMITED';
  const sent = stage === 'sent';

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={sent ? t('forgot.sentTitle') : t('forgot.title')}
      subtitle={sent ? undefined : t('forgot.body')}
      dismissible={!submitting}
      footer={
        sent ? (
          <AppButton label={t('forgot.done')} onPress={close} testID="forgot-done" />
        ) : (
          <>
            <AppButton
              label={t('forgot.submit')}
              loadingLabel={t('forgot.sending')}
              loading={submitting}
              onPress={() => void submit()}
              testID="forgot-submit"
            />
            <AppButton
              label={t('forgot.cancel')}
              variant="ghost"
              disabled={submitting}
              onPress={close}
              testID="forgot-cancel"
            />
          </>
        )
      }
      testID="forgot-sheet"
    >
      {sent ? (
        <View style={{ gap: theme.space[12] }} accessibilityLiveRegion="polite" testID="forgot-sent">
          <Text variant="bodyDefault">{t('forgot.sentBody')}</Text>
          <Text variant="bodyDefault" color="textSecondary">
            {minutes ? t('forgot.sentValidity', { minutes }) : t('forgot.sentValidityUnknown')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary">
            {t('forgot.sentSpam')}
          </Text>
          <Text variant="bodyDefault" color="textSecondary">
            {t('forgot.noEmail')}
          </Text>
        </View>
      ) : (
        <>
          {serverError ? (
            <InlineBanner
              tone="danger"
              title={rateLimited ? t('forgot.rateLimitedTitle') : t('forgot.errorTitle')}
              body={rateLimited ? t('forgot.rateLimitedBody') : describeError(serverError)}
              testID="forgot-error"
            />
          ) : null}
          <Controller
            control={control}
            name="login"
            render={({ field }) => (
              <TextField
                label={t('login.loginLabel')}
                placeholder={t('login.loginPlaceholder')}
                leftIcon={User}
                value={field.value}
                onChangeText={(text) => {
                  clearServerError();
                  field.onChange(text);
                }}
                onBlur={field.onBlur}
                error={loginError ? t(`validation.${loginError}`) : undefined}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                keyboardType="email-address"
                returnKeyType="send"
                onSubmitEditing={() => void submit()}
                disabled={submitting}
                testID="forgot-login"
              />
            )}
          />
          <Text variant="bodyDefault" color="textSecondary">
            {t('forgot.noEmail')}
          </Text>
        </>
      )}
    </BottomSheet>
  );
}
