import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, Icon, StatusChip, Text } from '@/components';
import type { Language } from '@/i18n';
import { useTheme } from '@/theme';

import { expiryText, qualificationChip } from '../presentation';
import type { QualificationResponse } from '../types';

export interface QualificationRowProps {
  item: QualificationResponse;
  language?: Language;
  onPress: () => void;
}

/** One record inside the list's group: the type, its status (icon and label) and the expiry with days left. */
export function QualificationRow({ item, language, onPress }: QualificationRowProps) {
  const theme = useTheme();
  const chip = qualificationChip(item.status, language);
  const expiry = expiryText(item, { language });
  const label = [item.type.name, chip.label, expiry.date, expiry.days].filter(Boolean).join(', ');
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`qualification-${item.id}`}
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
          <Text variant="bodyStrong" numberOfLines={2}>
            {item.type.name}
          </Text>
          <StatusChip
            label={chip.label}
            tone={chip.tone}
            icon={chip.icon}
            testID={`qualification-${item.id}-status`}
          />
          <View style={[styles.expiry, { columnGap: theme.space[8] }]}>
            <Text variant="labelCaption" color="textSecondary" tabular>
              {expiry.date}
            </Text>
            {expiry.days ? (
              <Text
                variant="numeralCaption"
                color={
                  item.status === 'VALID'
                    ? 'textSecondary'
                    : chip.tone === 'danger'
                      ? 'statusDangerText'
                      : 'statusWarningText'
                }
                testID={`qualification-${item.id}-days`}
              >
                {expiry.days}
              </Text>
            ) : null}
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
  expiry: { flexDirection: 'row', flexWrap: 'wrap' },
});
