import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components';
import { useTheme } from '@/theme';

const BADGE = 56;
const CHECK = 30;

/** Success badge with title and subtitle at the top of a result screen ("Request sent"). */
export function ResultHeader({
  title,
  subtitle,
  testID,
}: {
  title: string;
  subtitle: string;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { gap: theme.space[16], paddingTop: theme.space[24] }]} testID={testID}>
      <View style={[styles.badge, { backgroundColor: theme.colors.statusSuccess }]}>
        <Icon icon={Check} size={CHECK} color={theme.colors.statusOnSuccess} />
      </View>
      <View style={styles.flex}>
        <Text variant="headingH2" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="bodyDefault" color="textSecondary">
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
