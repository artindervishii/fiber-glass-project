import { ChevronDown, Plus, Trash2 } from 'lucide-react-native';
import { useMemo, useState, type ComponentRef, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppButton,
  BottomSheet,
  Card,
  haptics,
  Icon,
  ListGroup,
  RadioRow,
  Text,
  TextField,
} from '@/components';
import type { Language } from '@/i18n';
import { useTheme } from '@/theme';

import {
  activityAnchor,
  decimalSeparator,
  emptyQuantity,
  LIMITS,
  rowAnchor,
  rowField,
  type FormErrors,
  type QuantityDraft,
  type SiteReportForm,
} from '../form';
import { QUANTITY_UNITS } from '../types';
import { FieldMessage, Section, useFieldError } from './EditorSections';

const MAX_SUGGESTIONS = 6;

export interface QuantitiesSectionProps {
  form: SiteReportForm;
  errors: FormErrors;
  update: (change: Partial<SiteReportForm>, clears?: string[]) => void;
  suggestions: readonly string[];
  language?: Language;
  /**
   * Registers places on the screen: each row (`rowAnchor`), so the editor can scroll to a marked row, and each
   * Activity field with its suggestions (`activityAnchor`).
   */
  anchor?: (name: string) => Ref<ComponentRef<typeof View>>;
  /**
   * A row's Activity field got focus with suggestions to show. The editor scrolls the field to the top, so the
   * suggestions under it have the room above the keyboard (the keyboard's height isn't known on every phone).
   */
  onSuggestionsOpen?: (rowKey: string) => void;
}

/** Quantities: activity (with the project's usual ones), amount with the language's separator, and a unit. */
export function QuantitiesSection({
  form,
  errors,
  update,
  suggestions,
  language,
  anchor,
  onSuggestionsOpen,
}: QuantitiesSectionProps) {
  const { t } = useTranslation('siteReports');
  const fieldError = useFieldError();
  const [unitFor, setUnitFor] = useState<string | null>(null);
  const rows = form.quantities;
  const full = rows.length >= LIMITS.quantities;

  const changeRow = (key: string, change: Partial<QuantityDraft>, part: 'activity' | 'quantity' | 'unit') =>
    update({ quantities: rows.map((row) => (row.key === key ? { ...row, ...change } : row)) }, [
      rowField(key, part),
      'quantities',
    ]);
  const removeRow = (key: string) =>
    update({ quantities: rows.filter((row) => row.key !== key) }, [
      rowField(key, 'activity'),
      rowField(key, 'quantity'),
      rowField(key, 'unit'),
      'quantities',
    ]);
  const addRow = () => update({ quantities: [...rows, emptyQuantity()] });
  const picking = rows.find((row) => row.key === unitFor) ?? null;

  return (
    <Section title={t('quantities.title')} testID="site-report-quantities">
      {rows.map((row, index) => (
        <View key={row.key} ref={anchor?.(rowAnchor(row.key))} collapsable={false}>
          <QuantityRow
            row={row}
            index={index}
            errors={errors}
            suggestions={suggestions}
            language={language}
            activityRef={anchor?.(activityAnchor(row.key))}
            onSuggestionsOpen={() => onSuggestionsOpen?.(row.key)}
            onChange={(change, part) => changeRow(row.key, change, part)}
            onPickUnit={() => setUnitFor(row.key)}
            onRemove={() => removeRow(row.key)}
          />
        </View>
      ))}
      <FieldMessage message={fieldError(errors.quantities)} testID="site-report-quantities-error" />
      {full ? (
        <Text variant="labelCaption" color="textSecondary">
          {t('quantities.limit', { count: LIMITS.quantities })}
        </Text>
      ) : (
        <AppButton
          label={t('quantities.add')}
          icon={Plus}
          variant="outline"
          fullWidth={false}
          onPress={addRow}
          testID="site-report-quantity-add"
        />
      )}
      <BottomSheet
        visible={picking !== null}
        onClose={() => setUnitFor(null)}
        title={t('quantities.chooseUnit')}
        testID="site-report-unit-sheet"
      >
        <ListGroup>
          {QUANTITY_UNITS.map((unit) => (
            <RadioRow
              key={unit}
              label={t(`unitNames.${unit}`)}
              caption={t(`units.${unit}`)}
              selected={picking?.unit === unit}
              onPress={() => {
                if (picking) changeRow(picking.key, { unit }, 'unit');
                setUnitFor(null);
              }}
              testID={`site-report-unit-${unit}`}
            />
          ))}
        </ListGroup>
      </BottomSheet>
    </Section>
  );
}

interface QuantityRowProps {
  row: QuantityDraft;
  index: number;
  errors: FormErrors;
  suggestions: readonly string[];
  language?: Language;
  activityRef?: Ref<ComponentRef<typeof View>>;
  onSuggestionsOpen: () => void;
  onChange: (change: Partial<QuantityDraft>, part: 'activity' | 'quantity' | 'unit') => void;
  onPickUnit: () => void;
  onRemove: () => void;
}

function QuantityRow({
  row,
  index,
  errors,
  suggestions,
  language,
  activityRef,
  onSuggestionsOpen,
  onChange,
  onPickUnit,
  onRemove,
}: QuantityRowProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const fieldError = useFieldError();
  const [activityFocused, setActivityFocused] = useState(false);
  const separator = decimalSeparator(language);
  const unitError = fieldError(errors[rowField(row.key, 'unit')]);

  const matches = useMemo(() => {
    const typed = row.activity.trim().toLocaleLowerCase();
    return suggestions
      .filter((item) => item.toLocaleLowerCase() !== typed && item.toLocaleLowerCase().includes(typed))
      .slice(0, MAX_SUGGESTIONS);
  }, [row.activity, suggestions]);

  return (
    <Card testID={`site-report-quantity-${index}`}>
      <View style={{ gap: theme.space[12] }}>
        {/* The field's place on the screen: on focus it moves to the top, its suggestions open under it. */}
        <View ref={activityRef} collapsable={false} style={{ gap: theme.space[12] }}>
          <TextField
            label={t('quantities.activity')}
            value={row.activity}
            onChangeText={(activity) => onChange({ activity }, 'activity')}
            onFocus={() => {
              setActivityFocused(true);
              if (matches.length > 0) onSuggestionsOpen();
            }}
            onBlur={() => setActivityFocused(false)}
            maxLength={LIMITS.activity}
            autoCapitalize="sentences"
            error={fieldError(errors[rowField(row.key, 'activity')])}
            testID={`site-report-quantity-${index}-activity`}
          />
          {activityFocused && matches.length > 0 ? (
            <View style={{ gap: theme.space[6] }} testID={`site-report-quantity-${index}-suggestions`}>
              <Text variant="labelCaption" color="textSecondary">
                {t('quantities.suggestions')}
              </Text>
              <View style={[styles.wrap, { gap: theme.space[8] }]}>
                {matches.map((suggestion) => (
                  <Suggestion
                    key={suggestion}
                    label={suggestion}
                    onPress={() => onChange({ activity: suggestion }, 'activity')}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </View>
        <View style={[styles.amount, { gap: theme.space[8] }]}>
          <TextField
            label={t('quantities.quantity')}
            value={row.quantity}
            // The keypad's "." or "," always shows as the language's separator; the request gets a plain number.
            onChangeText={(text) =>
              onChange({ quantity: text.replace(/[.,]/g, separator).replace(/[^\d.,]/g, '') }, 'quantity')
            }
            keyboardType="decimal-pad"
            maxLength={10}
            error={fieldError(errors[rowField(row.key, 'quantity')])}
            containerStyle={styles.flex}
            testID={`site-report-quantity-${index}-amount`}
          />
          <View style={[styles.flex, { gap: theme.space[8] }]}>
            <Text variant="labelField">{t('quantities.unit')}</Text>
            <Pressable
              onPress={onPickUnit}
              accessibilityRole="button"
              accessibilityLabel={`${t('quantities.unit')}: ${row.unit ? t(`unitNames.${row.unit}`) : t('quantities.chooseUnit')}`}
              accessibilityHint={unitError}
              testID={`site-report-quantity-${index}-unit`}
              style={({ pressed }) => [
                styles.picker,
                {
                  minHeight: theme.size.input,
                  borderRadius: theme.radius.control,
                  borderWidth: unitError ? 2 : 1,
                  borderColor: unitError ? theme.colors.statusDanger : theme.colors.borderStrong,
                  paddingHorizontal: theme.space[12] - (unitError ? 1 : 0),
                  gap: theme.space[8],
                  backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault,
                },
              ]}
            >
              <Text
                variant="bodyInput"
                color={row.unit ? 'textPrimary' : 'textTertiary'}
                numberOfLines={1}
                style={styles.flex}
              >
                {row.unit ? t(`units.${row.unit}`) : t('quantities.chooseUnit')}
              </Text>
              <Icon icon={ChevronDown} size={theme.size.iconMd} color={theme.colors.textSecondary} />
            </Pressable>
            <FieldMessage message={unitError} />
          </View>
        </View>
        <AppButton
          label={t('quantities.remove')}
          icon={Trash2}
          variant="destructive-text"
          fullWidth={false}
          onPress={onRemove}
          testID={`site-report-quantity-${index}-remove`}
        />
      </View>
    </Card>
  );
}

/** A tappable activity the project used before; 48 px high. */
function Suggestion({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.suggestion,
        {
          minHeight: theme.size.choiceChip,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.borderStrong,
          paddingHorizontal: theme.space[12],
          backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceSunken,
        },
      ]}
    >
      <Text variant="labelControl" numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  amount: { flexDirection: 'row', alignItems: 'flex-start' },
  picker: { flexDirection: 'row', alignItems: 'center' },
  suggestion: { borderWidth: 1, justifyContent: 'center', maxWidth: '100%' },
});
