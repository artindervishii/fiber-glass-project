import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';
import { Icon } from './icons';
import { Text } from './Text';

export interface ChoiceChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const SELECTED_BORDER = 2;

/** One-tap choice (leave type, correction reason). Minimum 56 high, label wraps to two lines. */
export function ChoiceChip({ label, selected, onPress, disabled = false, testID, style }: ChoiceChipProps) {
  const theme = useTheme();
  const borderWidth = selected ? SELECTED_BORDER : 1;
  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected, disabled }}
      testID={testID}
      style={[styles.pressable, style]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.body,
            {
              minHeight: theme.size.choiceChip,
              borderRadius: theme.radius.control,
              borderWidth,
              paddingVertical: theme.space[8] - (borderWidth - 1),
              paddingHorizontal: theme.space[12] - (borderWidth - 1),
              gap: theme.space[8],
              borderColor: disabled
                ? theme.colors.borderDefault
                : selected
                  ? theme.colors.borderFocus
                  : theme.colors.borderStrong,
              backgroundColor: disabled
                ? theme.colors.surfaceSunken
                : selected
                  ? theme.colors.accentSubtle
                  : pressed
                    ? theme.colors.surfacePressed
                    : theme.colors.surfaceDefault,
            },
          ]}
        >
          {selected ? <Icon icon={Check} size={20} color={theme.colors.textAccent} /> : null}
          <Text
            variant="labelControl"
            color={disabled ? 'textDisabled' : 'textPrimary'}
            numberOfLines={2}
            style={styles.label}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: { flex: 1 },
  body: { flexDirection: 'row', alignItems: 'center' },
  label: { flexShrink: 1 },
});
