import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, StatusChip, Text } from '@/components';
import type { Language } from '@/i18n';
import { useTheme } from '@/theme';

import { briefingChip, briefingDateLine } from '../presentation';
import type { MyBriefingResponse } from '../types';

export interface BriefingRowProps {
  briefing: MyBriefingResponse;
  language?: Language;
  timeZone?: string;
  onPress: () => void;
}

/** A briefing in the list: its title, the status (icon and label) and the due or confirmation date. */
export function BriefingRow({ briefing, language, timeZone, onPress }: BriefingRowProps) {
  const theme = useTheme();
  const chip = briefingChip(briefing, language);
  const date = briefingDateLine(briefing, { language, timeZone });
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={[briefing.title, chip.label, date].join(', ')}
      testID={`briefing-row-${briefing.id}`}
      style={({ pressed }) => ({
        marginHorizontal: -theme.space[16],
        paddingHorizontal: theme.space[16],
        backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
      })}
    >
      <View
        style={[
          styles.row,
          { gap: theme.space[12], paddingVertical: theme.space[12], minHeight: theme.size.listRow },
        ]}
      >
        <View style={[styles.texts, { gap: theme.space[6] }]}>
          <Text variant="bodyStrong" numberOfLines={3}>
            {briefing.title}
          </Text>
          <View style={[styles.wrap, { gap: theme.space[8] }]}>
            <StatusChip label={chip.label} tone={chip.tone} icon={chip.icon} />
            <Text variant="labelCaption" color="textSecondary" tabular>
              {date}
            </Text>
          </View>
        </View>
        <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
