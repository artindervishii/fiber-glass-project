import { useRouter } from 'expo-router';
import { Clock } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, type FieldError } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { fieldErrorMessage, useErrorMessage } from '@/api';
import {
  AppButton,
  haptics,
  InlineBanner,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  TextField,
} from '@/components';
import { useTimesheetDay } from '@/features/hours/api';
import { ChoiceGrid } from '@/features/hours/components/ChoiceGrid';
import { FieldMessage } from '@/features/hours/components/FieldMessage';
import { QueryView } from '@/features/hours/components/QueryView';
import type { TimesheetDay } from '@/features/hours/types';
import { useMyProfile } from '@/features/profile/api';
import { formatDuration, formatTime, formatWeekdayShortDate, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { BreakStepper } from './components/BreakStepper';
import { RecordedCard } from './components/RecordedCard';
import {
  BREAK_STEP_MINUTES,
  MAX_BREAK_MINUTES,
  NOTE_MAX_LENGTH,
  type CorrectionValidationCode,
} from './correctionForm';
import { formatTimeInput, normaliseHhmm } from './time';
import type { CorrectionReason } from './types';
import { useCorrectionForm } from './useCorrectionForm';

export interface CorrectionFormScreenProps {
  date: string;
  reason: CorrectionReason | null;
  sessionId?: string;
}

/** Request a correction for one day (hours/request-correction, forms/correction-validation). */
export function CorrectionFormScreen({ date, reason, sessionId }: CorrectionFormScreenProps) {
  const { t } = useTranslation('corrections');
  const router = useRouter();
  const theme = useTheme();
  const day = useTimesheetDay(date);
  return (
    <Screen
      header={<ScreenHeader title={t('form.title')} onBack={() => router.back()} />}
      gap={theme.space[12]}
    >
      <QueryView
        query={day}
        testID="correction-form"
        loading={
          <View style={{ gap: theme.space[12] }}>
            <Skeleton height={92} radius={theme.radius.card} />
            <Skeleton height={82} />
            <Skeleton height={82} />
          </View>
        }
      >
        {(data) => <CorrectionForm day={data} reason={reason} sessionId={sessionId} />}
      </QueryView>
    </Screen>
  );
}

function CorrectionForm({
  day,
  reason,
  sessionId,
}: {
  day: TimesheetDay;
  reason: CorrectionReason | null;
  sessionId?: string;
}) {
  const { t } = useTranslation(['corrections', 'common']);
  const { t: tErrors } = useTranslation('errors');
  const theme = useTheme();
  const router = useRouter();
  const message = useErrorMessage();
  const supervisor = useMyProfile().data?.supervisor;
  const [serverError, setServerError] = useState<string | null>(null);
  const { form, session, reasons, preview, suggestedEndAt, submit, submitting, hasErrors } =
    useCorrectionForm({
      day,
      sessionId,
      reason,
      onSubmitted: (created) => {
        haptics.success();
        router.replace({ pathname: '/hours/corrections/[id]', params: { id: created.id, sent: '1' } });
      },
      onError: (error) => {
        haptics.warning();
        setServerError(message(error));
      },
    });
  const { errors } = form.formState;
  const tz = day.timeZone;

  const errorText = (error: FieldError | undefined, start = ''): string | undefined => {
    if (!error?.message) return undefined;
    if (error.message.startsWith('server:')) return fieldErrorMessage(error.message.slice(7), tErrors);
    const code = error.message as CorrectionValidationCode;
    if (code === 'END_BEFORE_START') return t('corrections:validation.END_BEFORE_START', { start });
    return t(`corrections:validation.${code}`);
  };

  const missingEnd = !session?.endedAt || session.flags.includes('MISSING_CLOCK_OUT');
  const recordedDate = `${formatWeekdayShortDate(parseLocalDate(day.date))} ${day.date.slice(0, 4)}`;
  const timeError = errorText(errors.start) ?? errorText(errors.end, form.getValues('start'));
  const endValue = form.watch('end');
  const showSuggestion =
    Boolean(suggestedEndAt) && !errors.end && endValue === formatTime(suggestedEndAt as string, tz);

  return (
    <>
      <RecordedCard
        title={t('corrections:form.recorded', { date: recordedDate })}
        values={[
          {
            label: t('corrections:form.start'),
            value: session ? formatTime(session.startedAt, tz) : t('corrections:form.missing'),
            color: session ? undefined : 'statusDangerText',
          },
          {
            label: t('corrections:form.end'),
            value:
              session?.endedAt && !missingEnd
                ? formatTime(session.endedAt, tz)
                : t('corrections:form.missing'),
            color: session?.endedAt && !missingEnd ? undefined : 'statusDangerText',
          },
          {
            label: t('corrections:form.break'),
            value: t('corrections:form.breakValue', { value: formatDuration(session?.breakMinutes ?? 0) }),
          },
        ]}
      />

      <View style={{ gap: theme.space[6] }}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          {(['start', 'end'] as const).map((name) => (
            <Controller
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <TextField
                  label={t(
                    name === 'start' ? 'corrections:form.correctStart' : 'corrections:form.correctEnd',
                  )}
                  value={field.value}
                  onChangeText={(text) => {
                    setServerError(null);
                    field.onChange(formatTimeInput(text));
                  }}
                  onBlur={() => {
                    field.onChange(normaliseHhmm(field.value));
                    field.onBlur();
                  }}
                  leftIcon={Clock}
                  keyboardType="number-pad"
                  maxLength={5}
                  placeholder="––:––"
                  invalid={Boolean(errors[name])}
                  containerStyle={styles.flex}
                  testID={`correction-${name}`}
                />
              )}
            />
          ))}
        </View>
        {timeError ? (
          <FieldMessage message={timeError} testID="correction-time-error" />
        ) : showSuggestion ? (
          <FieldMessage
            tone="suggestion"
            message={t('corrections:form.suggested', { time: formatTime(suggestedEndAt as string, tz) })}
            testID="correction-suggestion"
          />
        ) : null}
      </View>

      <Controller
        control={form.control}
        name="breakMinutes"
        render={({ field }) => (
          <BreakStepper
            label={t('corrections:form.breakTotal')}
            minutes={field.value}
            onChange={(minutes) => {
              field.onChange(minutes);
              void form.trigger('breakMinutes');
            }}
            step={BREAK_STEP_MINUTES}
            max={MAX_BREAK_MINUTES}
            error={errorText(errors.breakMinutes)}
            testID="correction-break"
          />
        )}
      />

      <Controller
        control={form.control}
        name="reason"
        render={({ field }) => (
          <ChoiceGrid<CorrectionReason>
            label={t('corrections:form.reason')}
            options={reasons.map((value) => ({ value, label: t(`corrections:reason.${value}`) }))}
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              void form.trigger('reason');
            }}
            error={errorText(errors.reason)}
            testID="correction-reason"
          />
        )}
      />

      {form.watch('reason') === 'OTHER' ? (
        <Controller
          control={form.control}
          name="note"
          render={({ field }) => (
            <TextField
              label={t('corrections:form.note')}
              placeholder={t('corrections:form.notePlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              multiline
              maxLength={NOTE_MAX_LENGTH}
              error={errorText(errors.note)}
              testID="correction-note"
            />
          )}
        />
      ) : null}

      {preview === 'hidden' ? null : (
        <View style={[styles.row, { gap: theme.space[12] }]} accessible testID="correction-preview">
          <Text variant="bodyDefault" color="textSecondary" style={styles.flex}>
            {t('corrections:form.newTotal')}
          </Text>
          <Text variant="numeralRow" color={preview === 'invalid' ? 'textTertiary' : 'textPrimary'}>
            {t('common:format.hoursValue', {
              value: preview === 'invalid' ? '–:––' : formatDuration(preview.minutes),
            })}
          </Text>
        </View>
      )}

      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        {serverError ? (
          <InlineBanner tone="danger" title={serverError} testID="correction-server-error" />
        ) : null}
        <Text variant="labelCaption" color="textTertiary" align="center">
          {hasErrors
            ? t('corrections:form.fixToSend')
            : supervisor
              ? t('corrections:form.reviewedBy', { name: supervisor.name })
              : t('corrections:form.reviewedBySupervisor')}
        </Text>
        <AppButton
          label={t('corrections:form.submit')}
          loadingLabel={t('corrections:form.sending')}
          loading={submitting}
          disabled={hasErrors}
          onPress={() => submit()}
          testID="correction-submit"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  footer: { marginTop: 'auto' },
});
