import { Minus, Plus, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { fieldErrorMessage } from '@/api';
import { Card, ChoiceChip, haptics, Icon, Text, TextField } from '@/components';
import { formatDuration, formatTime } from '@/i18n/format';
import { useTheme } from '@/theme';

import { LIMITS, parseTemperature, type FormErrors, type SiteReportForm } from '../form';
import { WEATHER_CONDITIONS, type SiteReportCrewMember } from '../types';

/** Localised text for a form error code, or undefined when the field has none. */
export function useFieldError(): (code: string | undefined) => string | undefined {
  const { t } = useTranslation('errors');
  return (code) => (code ? fieldErrorMessage(code, t) : undefined);
}

/** A titled block of the editor; the title is a header for screen readers. */
export function Section({
  title,
  caption,
  children,
  testID,
}: {
  title: string;
  caption?: string;
  children: ReactNode;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space[12] }} testID={testID}>
      <View style={{ gap: theme.space[2] }}>
        <Text variant="headingTitle" accessibilityRole="header">
          {title}
        </Text>
        {caption ? (
          <Text variant="labelCaption" color="textSecondary">
            {caption}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** An error line under a group of controls (the weather chips, the photo grid). */
export function FieldMessage({ message, testID }: { message?: string; testID?: string }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.row, { gap: theme.space[6] }]} accessibilityLiveRegion="polite" testID={testID}>
      <Icon icon={TriangleAlert} size={theme.size.iconSm} color={theme.colors.statusDangerText} />
      <Text variant="labelCaption" color="statusDangerText" style={styles.flex}>
        {message}
      </Text>
    </View>
  );
}

type Update = (change: Partial<SiteReportForm>, clears?: string[]) => void;

export interface WeatherSectionProps {
  form: SiteReportForm;
  errors: FormErrors;
  update: Update;
}

/** Weather: one condition (needed to submit) and an optional temperature in whole degrees. */
export function WeatherSection({ form, errors, update }: WeatherSectionProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const fieldError = useFieldError();
  return (
    <Section title={t('weather.title')} testID="site-report-weather">
      <View style={[styles.grid, { gap: theme.space[8] }]} accessibilityRole="radiogroup">
        {WEATHER_CONDITIONS.map((condition) => (
          <View key={condition} style={styles.cell}>
            <ChoiceChip
              label={t(`weather.condition.${condition}`)}
              selected={form.condition === condition}
              onPress={() =>
                update({ condition: form.condition === condition ? null : condition }, [
                  'weather',
                  'temperature',
                ])
              }
              testID={`site-report-weather-${condition}`}
            />
          </View>
        ))}
      </View>
      <FieldMessage message={fieldError(errors.weather)} testID="site-report-weather-error" />
      <TemperatureField
        value={form.temperature}
        error={fieldError(errors.temperature)}
        onChange={(temperature) => update({ temperature }, ['temperature'])}
      />
    </Section>
  );
}

function clamp(value: number): number {
  return Math.min(LIMITS.temperatureMax, Math.max(LIMITS.temperatureMin, value));
}

/** Whole degrees with − and + steppers (48 px) on either side of a number field. */
function TemperatureField({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const step = (delta: number) => {
    const current = parseTemperature(value) ?? 0;
    onChange(String(clamp(current + delta)));
  };
  const current = parseTemperature(value);
  // The steppers line up with the field under its label (whose height grows with the font size).
  const { fontScale } = useWindowDimensions();
  const label = theme.text.labelField;
  const offset =
    (label.style.lineHeight ?? 0) * Math.min(fontScale, label.maxFontSizeMultiplier) + theme.space[8];
  const buttonStyle = { marginTop: offset };
  return (
    <View style={[styles.stepper, { gap: theme.space[8] }]}>
      <StepButton
        label={t('weather.colder')}
        icon={Minus}
        onPress={() => step(-1)}
        disabled={current !== null && current <= LIMITS.temperatureMin}
        style={buttonStyle}
        testID="site-report-temperature-down"
      />
      <TextField
        label={t('weather.temperature')}
        value={value}
        onChangeText={(text) => onChange(text.replace(/[^\d\-−]/g, '').slice(0, 3))}
        keyboardType="numeric"
        maxLength={3}
        error={error}
        right={
          <Text variant="bodyDefault" color="textSecondary">
            {t('weather.unit')}
          </Text>
        }
        containerStyle={styles.flex}
        testID="site-report-temperature"
      />
      <StepButton
        label={t('weather.warmer')}
        icon={Plus}
        onPress={() => step(1)}
        disabled={current !== null && current >= LIMITS.temperatureMax}
        style={buttonStyle}
        testID="site-report-temperature-up"
      />
    </View>
  );
}

/** A 48 × 48 outlined icon button (the temperature steppers). */
function StepButton({
  label,
  icon,
  onPress,
  disabled,
  style,
  testID,
}: {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  disabled: boolean;
  style: { marginTop: number };
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.step,
        {
          width: theme.size.touchMinimum,
          height: theme.size.input,
          borderRadius: theme.radius.control,
          borderColor: disabled ? theme.colors.borderDefault : theme.colors.borderStrong,
          backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault,
        },
        style,
      ]}
    >
      <Icon
        icon={icon}
        size={theme.size.iconMd}
        color={disabled ? theme.colors.textDisabled : theme.colors.textPrimary}
      />
    </Pressable>
  );
}

export interface CrewSectionProps {
  crew: SiteReportCrewMember[];
  totalMinutes: number;
  timeZone?: string;
}

/** Who worked at the site that day, from attendance: read-only, with a tabular total. */
export function CrewSection({ crew, totalMinutes, timeZone }: CrewSectionProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  return (
    <Section title={t('crew.title')} caption={t('crew.caption')} testID="site-report-crew">
      <Card padding={0}>
        {crew.length === 0 ? (
          <View style={{ padding: theme.space[16] }}>
            <Text variant="bodyDefault" color="textSecondary">
              {t('crew.empty')}
            </Text>
          </View>
        ) : (
          <>
            {crew.map((member, index) => {
              const start = formatTime(member.firstStartAt, timeZone);
              const end = member.working
                ? t('crew.working')
                : member.lastEndAt
                  ? formatTime(member.lastEndAt, timeZone)
                  : '';
              const hours = t('crew.hours', { duration: formatDuration(member.workedMinutes) });
              return (
                <View
                  key={member.employee.id}
                  accessible
                  accessibilityLabel={[
                    member.employee.displayName,
                    t('crew.span', { start, end }),
                    hours,
                  ].join(', ')}
                  style={[
                    styles.crewRow,
                    {
                      gap: theme.space[12],
                      paddingHorizontal: theme.space[16],
                      paddingVertical: theme.space[12],
                      borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: theme.colors.borderDefault,
                    },
                  ]}
                  testID={`site-report-crew-${member.employee.id}`}
                >
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{member.employee.displayName}</Text>
                    <Text variant="numeralCaption" color="textSecondary" tabular>
                      {t('crew.span', { start, end })}
                    </Text>
                  </View>
                  <Text variant="numeralBody" tabular>
                    {hours}
                  </Text>
                </View>
              );
            })}
            <View
              accessible
              style={[
                styles.crewRow,
                {
                  gap: theme.space[12],
                  paddingHorizontal: theme.space[16],
                  paddingVertical: theme.space[12],
                  backgroundColor: theme.colors.surfaceSunken,
                  borderBottomLeftRadius: theme.radius.card,
                  borderBottomRightRadius: theme.radius.card,
                },
              ]}
              testID="site-report-crew-total"
            >
              <Text variant="bodyStrong" style={styles.flex}>
                {`${t('crew.total')} · ${t('crew.people', { count: crew.length })}`}
              </Text>
              <Text variant="numeralBody" tabular>
                {t('crew.hours', { duration: formatDuration(totalMinutes) })}
              </Text>
            </View>
          </>
        )}
      </Card>
    </Section>
  );
}

export interface TextSectionProps {
  field: 'workPerformed' | 'obstructions' | 'incidents' | 'notes';
  form: SiteReportForm;
  errors: FormErrors;
  update: Update;
}

const TEXT_LABELS = {
  workPerformed: 'work',
  obstructions: 'obstructions',
  incidents: 'incidents',
  notes: 'notes',
} as const;

/** A multi-line text with its limit and a counter. */
export function TextSection({ field, form, errors, update }: TextSectionProps) {
  const { t } = useTranslation('siteReports');
  const fieldError = useFieldError();
  const key = TEXT_LABELS[field];
  return (
    <TextField
      label={t(`${key}.title`)}
      helper={t(`${key}.helper`)}
      value={form[field]}
      onChangeText={(text) => update({ [field]: text }, [field])}
      multiline
      maxLength={field === 'workPerformed' ? LIMITS.workPerformed : LIMITS.longText}
      showCounter
      error={fieldError(errors[field])}
      textAlignVertical="top"
      autoCapitalize="sentences"
      testID={`site-report-${field}`}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { flexBasis: '47%', flexGrow: 1 },
  stepper: { flexDirection: 'row', alignItems: 'flex-start' },
  crewRow: { flexDirection: 'row', alignItems: 'center' },
  step: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
