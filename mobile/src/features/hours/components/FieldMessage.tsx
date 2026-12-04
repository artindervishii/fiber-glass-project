import { Check, TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components';
import { useTheme } from '@/theme';

/**
 * Line under a custom field, matching TextField: an error (Status/Danger Text, warning icon) or a
 * confirmation such as the suggested time (Status/Success Text, check icon).
 */
export function FieldMessage({
  message,
  tone = 'error',
  testID,
}: {
  message: string;
  tone?: 'error' | 'suggestion';
  testID?: string;
}) {
  const theme = useTheme();
  const color = tone === 'error' ? 'statusDangerText' : 'statusSuccessText';
  return (
    <View style={[styles.row, { gap: theme.space[6] }]} accessibilityLiveRegion="polite" testID={testID}>
      <Icon
        icon={tone === 'error' ? TriangleAlert : Check}
        size={theme.size.iconSm}
        color={theme.colors[color]}
      />
      <Text variant="labelCaption" color={color} style={styles.text}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  text: { flex: 1 },
});
