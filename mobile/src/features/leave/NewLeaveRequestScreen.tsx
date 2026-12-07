import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, type FieldError } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { fieldErrorMessage, useErrorMessage } from '@/api';
import {
  AppButton,
  CertificateUpload,
  DateRangeSheet,
  haptics,
  InlineBanner,
  Screen,
  ScreenHeader,
  Text,
  TextField,
} from '@/components';
import { ChoiceGrid } from '@/features/hours/components/ChoiceGrid';
import { FieldMessage } from '@/features/hours/components/FieldMessage';
import { useToday } from '@/features/hours/useToday';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { formatWeekdayShortDate, parseLocalDate, toIsoDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { useLeaveBalance, useLeavePreview } from './api';
import { useCertificatePicker } from './certificates/useCertificatePicker';
import { CertificateEntryCard } from './components/CertificateEntryCard';
import { DateField } from './components/DateField';
import { FileSourceSheet } from './components/FileSourceSheet';
import { BalanceLineSkeleton, WorkingDaysSkeleton } from './components/LeaveSkeletons';
import {
  BalanceCard,
  excludedHolidaysText,
  WorkingDaysCard,
  WorkingDaysChip,
} from './components/PreviewBlocks';
import { coveredDays, LEAVE_NOTE_MAX_LENGTH, type LeaveValidationCode } from './leaveForm';
import { useSheetOffDays } from './offDays';
import { formatDateRange } from './presentation';
import { LEAVE_TYPES, type LeaveType } from './types';
import { useLeaveRequestForm } from './useLeaveRequestForm';

export interface NewLeaveRequestScreenProps {
  initialType?: LeaveType;
  initialFrom?: string | null;
  initialTo?: string | null;
}

/** New leave request (leave/new-request, sick-leave, insufficient-balance, forms/leave-*). */
export function NewLeaveRequestScreen({
  initialType = 'ANNUAL',
  initialFrom = null,
  initialTo = null,
}: NewLeaveRequestScreenProps) {
  const { t, i18n } = useTranslation(['leave', 'common']);
  const { t: tErrors } = useTranslation('errors');
  const theme = useTheme();
  const router = useRouter();
  const today = useToday();
  const message = useErrorMessage();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const supervisor = useMyProfile().data?.supervisor;
  const balanceQuery = useLeaveBalance(today.getFullYear());
  const balance = balanceQuery.data;
  const [serverError, setServerError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const sheetOffDays = useSheetOffDays(pickerOpen);
  const [pending, setPending] = useState<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });

  const leave = useLeaveRequestForm({
    initialType,
    initialFrom,
    initialTo,
    onSubmitted: (request, { showDetails }) => {
      haptics.success();
      if (showDetails) router.replace({ pathname: '/leave/[id]', params: { id: request.id } });
      else router.replace({ pathname: '/leave/sent/[id]', params: { id: request.id } });
    },
    onError: (error) => {
      haptics.warning();
      setServerError(message(error));
    },
  });
  const { form, type, from, to, preview, verdict } = leave;
  const { errors } = form.formState;
  const sheetPreview = useLeavePreview({
    type,
    startDate: pending.from,
    endDate: pending.to ?? pending.from,
  });
  const picker = useCertificatePicker((file) => leave.certificates.add(file));
  const sheetHolidays =
    sheetPreview.data && pending.from ? excludedHolidaysText(sheetPreview.data, language) : null;

  const errorText = (error: FieldError | undefined): string | undefined => {
    if (!error?.message) return undefined;
    if (error.message.startsWith('server:')) return fieldErrorMessage(error.message.slice(7), tErrors);
    return t(`leave:validation.${error.message as LeaveValidationCode}`);
  };
  const dateError = errorText(errors.from) ?? errorText(errors.to);
  const sick = type === 'SICK';
  const dateLabel = (iso: string | null) =>
    iso ? formatWeekdayShortDate(parseLocalDate(iso), language) : null;

  return (
    <Screen
      header={<ScreenHeader title={t('leave:form.title')} onBack={() => router.back()} />}
      gap={theme.space[16]}
    >
      <Controller
        control={form.control}
        name="type"
        render={({ field }) => (
          <ChoiceGrid<LeaveType>
            label={t('leave:form.type')}
            options={LEAVE_TYPES.map((value) => ({ value, label: t(`leave:form.typeChoice.${value}`) }))}
            value={field.value}
            onChange={(value) => {
              setServerError(null);
              field.onChange(value);
            }}
            testID="leave-type"
          />
        )}
      />

      <View style={{ gap: theme.space[6] }}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <DateField
            label={t('leave:form.from')}
            value={dateLabel(from)}
            placeholder={t('leave:form.selectDate')}
            invalid={Boolean(errors.from) || verdict.shortfall || verdict.overlap}
            onPress={() => {
              setPending({ from, to });
              setPickerOpen(true);
            }}
            testID="leave-from"
          />
          <DateField
            label={t('leave:form.to')}
            value={dateLabel(to)}
            placeholder={t('leave:form.selectDate')}
            invalid={Boolean(errors.to) || verdict.shortfall || verdict.overlap}
            onPress={() => {
              setPending({ from, to });
              setPickerOpen(true);
            }}
            testID="leave-to"
          />
        </View>
        {dateError ? <FieldMessage message={dateError} testID="leave-date-error" /> : null}
      </View>

      {preview && from && to && !dateError ? (
        verdict.shortfall ? (
          <ShortfallBlock
            requested={preview.workingDays}
            left={coveredDays(preview)}
            shortfall={preview.shortfallDays}
            shortenedRange={
              preview.shortenedEndDate ? formatDateRange(from, preview.shortenedEndDate, { language }) : null
            }
            shortenedDays={coveredDays(preview)}
            onShorten={() => {
              if (preview.shortenedEndDate)
                form.setValue('to', preview.shortenedEndDate, { shouldValidate: true });
            }}
            onUnpaid={() => void leave.submitWithUnpaid()}
            unpaidLoading={leave.unpaidSubmitting}
          />
        ) : verdict.overlap ? (
          <InlineBanner
            tone="danger"
            title={t('leave:form.overlapTitle')}
            body={t('leave:form.overlapBody', {
              list: preview.overlapping
                .map(
                  (o) =>
                    `${t(`leave:type.${o.type}`)} ${formatDateRange(o.startDate, o.endDate, { language })}`,
                )
                .join(', '),
            })}
            testID="leave-overlap"
          />
        ) : verdict.noWorkingDays ? (
          <InlineBanner tone="info" title={t('leave:form.noWorkingDays')} testID="leave-no-working-days" />
        ) : sick ? (
          <WorkingDaysChip days={preview.workingDays} />
        ) : (
          <WorkingDaysCard preview={preview} />
        )
      ) : leave.previewLoading && from && to && !dateError ? (
        // The first preview of this form: later ones keep the previous numbers until the new ones arrive.
        <WorkingDaysSkeleton chip={sick} />
      ) : null}

      {type === 'ANNUAL' && !verdict.shortfall && (preview || balance) ? (
        <BalanceCard
          before={preview && from && to ? preview.balanceBefore : (balance?.remainingDays ?? 0)}
          after={preview && from && to ? preview.balanceAfter : null}
        />
      ) : type === 'ANNUAL' && !preview && balanceQuery.isPending && balanceQuery.isFetching ? (
        <BalanceLineSkeleton />
      ) : null}

      {sick ? (
        <View style={{ gap: theme.space[8] }}>
          <Text variant="labelField">{t('leave:certificate.title')}</Text>
          {leave.drafts.length === 0 ? (
            <CertificateUpload
              state="empty"
              title={t('leave:certificate.addTitle')}
              onTakePhoto={picker.takePhoto}
              onChooseFile={picker.chooseFile}
              testID="certificate-empty"
            />
          ) : (
            leave.drafts.map((entry) => (
              <CertificateEntryCard
                key={entry.id}
                entry={entry}
                onRetry={leave.certificates.retry}
                onRemove={(id) => leave.certificates.remove([id])}
              />
            ))
          )}
          {leave.drafts.some((entry) => entry.status === 'uploaded') ? (
            <AppButton
              label={t('leave:certificate.addPage')}
              icon={Plus}
              variant="text"
              size="compact"
              fullWidth={false}
              onPress={picker.chooseFile}
              testID="certificate-add-page"
            />
          ) : leave.drafts.length === 0 ? (
            <Text variant="labelCaption" color="textTertiary">
              {t('leave:certificate.later')}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Controller
        control={form.control}
        name="note"
        render={({ field }) => (
          <TextField
            label={t('leave:form.note')}
            placeholder={t('leave:form.notePlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            multiline
            maxLength={LEAVE_NOTE_MAX_LENGTH}
            error={errorText(errors.note)}
            testID="leave-note"
          />
        )}
      />

      <View style={[styles.footer, { gap: theme.space[12], paddingTop: theme.space[16] }]}>
        {serverError ? <InlineBanner tone="danger" title={serverError} testID="leave-server-error" /> : null}
        {leave.submitting || leave.uploading || leave.failed ? (
          <Text variant="labelCaption" color="textTertiary" align="center">
            {leave.submitting
              ? supervisor
                ? t('leave:form.sendingTo', { name: supervisor.name })
                : t('leave:form.sending')
              : leave.uploading
                ? t('leave:certificate.waitForUpload')
                : t('leave:certificate.submitAnyway')}
          </Text>
        ) : null}
        <AppButton
          label={t('leave:form.submit')}
          loadingLabel={t('leave:form.sending')}
          loading={leave.submitting}
          disabled={leave.submitDisabled || leave.unpaidSubmitting}
          onPress={() => {
            setServerError(null);
            return leave.submit();
          }}
          testID="leave-submit"
        />
      </View>

      <DateRangeSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        from={from ? parseLocalDate(from) : null}
        to={to ? parseLocalDate(to) : null}
        minDate={sick ? undefined : today}
        onChange={(range) =>
          setPending({
            from: range.from ? toIsoDate(range.from) : null,
            to: range.to ? toIsoDate(range.to) : null,
          })
        }
        offDays={sheetOffDays.offDays}
        onMonthChange={sheetOffDays.onMonthChange}
        workingDays={sheetPreview.data && pending.from ? sheetPreview.data.workingDays : null}
        note={sheetHolidays ? t('leave:form.holidaysLeftOut', { list: sheetHolidays }) : undefined}
        onApply={(range) => {
          setPickerOpen(false);
          setServerError(null);
          form.setValue('from', toIsoDate(range.from), { shouldValidate: form.formState.isSubmitted });
          form.setValue('to', toIsoDate(range.to), { shouldValidate: form.formState.isSubmitted });
          form.clearErrors(['from', 'to']);
        }}
        testID="leave-date-sheet"
      />
      <FileSourceSheet {...picker.sourceSheet} />
    </Screen>
  );
}

function ShortfallBlock({
  requested,
  left,
  shortfall,
  shortenedRange,
  shortenedDays,
  onShorten,
  onUnpaid,
  unpaidLoading,
}: {
  requested: number;
  left: number;
  shortfall: number;
  shortenedRange: string | null;
  shortenedDays: number;
  onShorten: () => void;
  onUnpaid: () => void;
  unpaidLoading: boolean;
}) {
  const { t } = useTranslation('leave');
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space[12] }} testID="leave-shortfall">
      <InlineBanner
        tone="danger"
        title={t('form.shortfallTitle')}
        body={t('form.shortfallBody', { requested, left, count: shortfall })}
        // Outlined in Status/Danger as drawn (leave/insufficient-balance).
        style={{ borderWidth: 1, borderColor: theme.colors.statusDanger }}
      />
      {shortenedRange && shortenedDays > 0 ? (
        <AppButton
          label={t('form.shorten', { count: shortenedDays, range: shortenedRange })}
          variant="secondary"
          size="compact"
          onPress={onShorten}
          testID="leave-shorten"
        />
      ) : null}
      <AppButton
        label={t('form.takeUnpaid', { count: shortfall })}
        variant="text"
        loading={unpaidLoading}
        onPress={onUnpaid}
        testID="leave-take-unpaid"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  footer: { marginTop: 'auto' },
});
