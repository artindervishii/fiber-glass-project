import { CircleAlert, Eye, EyeOff, Lock, TriangleAlert } from 'lucide-react-native';
import { forwardRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputBlurEvent,
  type TextInputFocusEvent,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme';

import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

export interface TextFieldProps extends Omit<
  TextInputProps,
  'style' | 'secureTextEntry' | 'placeholderTextColor'
> {
  label: string;
  /** Error message under the field (already localized). Shows the error state. */
  error?: string | null;
  /** Error border without a message under the field (e.g. the password after wrong credentials). */
  invalid?: boolean;
  /** Helper text under the field when there is no error. */
  helper?: string;
  /** Password field with a visibility toggle. */
  secure?: boolean;
  /** Greyed out, not focusable. */
  disabled?: boolean;
  /** Company-managed or recorded value: sunken fill with a lock icon. */
  readOnly?: boolean;
  leftIcon?: LucideIcon;
  /** Shows "count / maxLength" under a multi-line field. */
  showCounter?: boolean;
  /** Extra element at the right edge (e.g. a unit). */
  right?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

const BORDER = 1;
const BORDER_ACTIVE = 2;
const MULTILINE_MIN_HEIGHT = 88;
/** Inner side padding of a field. */
const FIELD_PADDING = 12;

/**
 * Text field: 48 px, radius 8, a control border (3:1), cyan only while focused, red with a message on error.
 * States: default, focused, filled, error, disabled and read-only.
 */
export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  {
    label,
    error,
    invalid = false,
    helper,
    secure = false,
    disabled = false,
    readOnly = false,
    leftIcon,
    showCounter = false,
    right,
    containerStyle,
    multiline,
    value,
    maxLength,
    onFocus,
    onBlur,
    editable = true,
    ...inputProps
  },
  ref,
) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const inactive = disabled || readOnly;
  const hasMessage = Boolean(error) && !inactive;
  const hasError = (hasMessage || invalid) && !inactive;
  // The eye toggle needs a value to reveal; an empty secure field in error shows the alert icon instead.
  const showToggle = secure && !inactive && Boolean(value);

  const borderColor = hasError
    ? theme.colors.statusDanger
    : focused
      ? theme.colors.borderFocus
      : inactive
        ? theme.colors.borderDefault
        : theme.colors.borderStrong;
  const borderWidth = hasError || focused ? BORDER_ACTIVE : BORDER;
  // Keep the content still when the border thickens.
  const paddingHorizontal = FIELD_PADDING - (borderWidth - BORDER);
  const leading = readOnly ? Lock : leftIcon;

  const handleFocus = (event: TextInputFocusEvent) => {
    setFocused(true);
    onFocus?.(event);
  };
  const handleBlur = (event: TextInputBlurEvent) => {
    setFocused(false);
    onBlur?.(event);
  };

  return (
    <View style={[styles.container, { gap: theme.space[8] }, containerStyle]}>
      <Text variant="labelField" color={disabled ? 'textTertiary' : 'textPrimary'}>
        {label}
      </Text>
      <View
        style={[
          styles.field,
          {
            minHeight: multiline ? MULTILINE_MIN_HEIGHT : theme.size.input,
            borderRadius: theme.radius.control,
            borderColor,
            borderWidth,
            paddingHorizontal,
            gap: theme.space[8],
            backgroundColor: inactive ? theme.colors.surfaceSunken : theme.colors.surfaceDefault,
            alignItems: multiline ? 'flex-start' : 'center',
            paddingVertical: multiline ? theme.space[12] : 0,
          },
        ]}
      >
        {leading ? (
          <Icon
            icon={leading}
            size={theme.size.iconMd}
            color={inactive ? theme.colors.textDisabled : theme.colors.textTertiary}
          />
        ) : null}
        <TextInput
          ref={ref}
          {...inputProps}
          value={value}
          maxLength={maxLength}
          multiline={multiline}
          editable={!inactive && editable}
          secureTextEntry={secure && !revealed}
          onFocus={handleFocus}
          onBlur={handleBlur}
          accessibilityLabel={label}
          accessibilityState={{ disabled: inactive }}
          accessibilityHint={error ?? helper}
          placeholderTextColor={theme.colors.textTertiary}
          selectionColor={theme.colors.borderFocus}
          cursorColor={theme.colors.borderFocus}
          maxFontSizeMultiplier={theme.text.bodyInput.maxFontSizeMultiplier}
          style={[
            styles.input,
            theme.text.bodyInput.style,
            { color: inactive ? theme.colors.textDisabled : theme.colors.textPrimary },
            multiline ? styles.multiline : null,
          ]}
        />
        {showToggle ? (
          <Pressable
            onPress={() => setRevealed((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={revealed ? t('field.hidePassword') : t('field.showPassword')}
            hitSlop={12}
            style={[styles.trailing, { minWidth: theme.size.icon, minHeight: theme.size.icon }]}
          >
            <Icon
              icon={revealed ? EyeOff : Eye}
              size={theme.size.iconMd}
              color={theme.colors.textSecondary}
            />
          </Pressable>
        ) : null}
        {hasMessage && !showToggle ? (
          <Icon icon={CircleAlert} size={theme.size.iconMd} color={theme.colors.statusDanger} />
        ) : null}
        {right}
      </View>
      {hasMessage ? (
        <View style={[styles.message, { gap: theme.space[6] }]} accessibilityLiveRegion="polite">
          <Icon icon={TriangleAlert} size={theme.size.iconSm} color={theme.colors.statusDangerText} />
          <Text variant="labelCaption" color="statusDangerText" style={styles.messageText}>
            {error}
          </Text>
        </View>
      ) : helper || (showCounter && maxLength) ? (
        <View style={styles.message}>
          <Text variant="labelCaption" color="textTertiary" style={styles.messageText}>
            {helper ?? ''}
          </Text>
          {showCounter && maxLength ? (
            <Text variant="labelCaption" color="textTertiary">
              {`${value?.length ?? 0} / ${maxLength}`}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch' },
  field: { flexDirection: 'row' },
  input: { flex: 1, paddingVertical: 0, includeFontPadding: false },
  multiline: { textAlignVertical: 'top', minHeight: 60 },
  trailing: { alignItems: 'center', justifyContent: 'center' },
  message: { flexDirection: 'row', alignItems: 'flex-start' },
  messageText: { flex: 1 },
});
