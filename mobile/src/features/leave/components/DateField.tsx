import { Calendar } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, Text } from '@/components';
import { useTheme } from '@/theme';

const BORDER = 1;
const BORDER_ERROR = 2;
const PADDING = 14;
const MIN_FONT_SCALE = 0.8;

export interface DateFieldProps {
  label: string;
  /** Formatted date, or null for the placeholder. */
  value: string | null;
  placeholder: string;
  onPress: () => void;
  /** Red border (the message is shown under the row). */
  invalid?: boolean;
  testID?: string;
}

/** From / To field that opens the date range sheet (leave/new-request). */
export function DateField({ label, value, placeholder, onPress, invalid = false, testID }: DateFieldProps) {
  const theme = useTheme();
  return (
    <View style={[styles.flex, { gap: theme.space[6] }]}>
      <Text variant="labelField">{label}</Text>
      <Pressable
        testID={testID}
        onPress={() => {
          haptics.light();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ?? placeholder}`}
        style={({ pressed }) => [
          styles.field,
          {
            minHeight: theme.size.input,
            borderRadius: theme.radius.control,
            paddingHorizontal: PADDING - (invalid ? BORDER_ERROR - BORDER : 0),
            gap: theme.space[8],
            borderWidth: invalid ? BORDER_ERROR : BORDER,
            borderColor: invalid ? theme.colors.statusDangerText : theme.colors.borderStrong,
            backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surfaceDefault,
          },
        ]}
      >
        <Icon
          icon={Calendar}
          size={20}
          color={invalid ? theme.colors.statusDangerText : theme.colors.textSecondary}
        />
        <Text
          variant={value ? 'bodyStrong' : 'bodyInput'}
          color={value ? 'textPrimary' : 'textTertiary'}
          numberOfLines={1}
          // Half-width fields on a 360 dp phone: shrink a long German date a little rather than cut it.
          adjustsFontSizeToFit
          minimumFontScale={MIN_FONT_SCALE}
          style={styles.flex}
        >
          {value ?? placeholder}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { flexDirection: 'row', alignItems: 'center' },
});
