import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { useTheme } from '@/theme';

import { parseBriefingContent } from '../content';

const BULLET = 6;

/**
 * The briefing text, large and readable: paragraphs and "- " lists as native rows (no HTML, no web view). A
 * list's lead-in line is its heading and sits close to its items.
 */
export function BriefingContent({ content }: { content: string }) {
  const theme = useTheme();
  const blocks = useMemo(() => parseBriefingContent(content), [content]);
  // Centre the bullet on the first line of its item.
  const bulletTop = (theme.text.bodyLarge.style.lineHeight ?? BULLET) / 2 - BULLET / 2;
  return (
    <View style={{ gap: theme.space[16] }} testID="briefing-content">
      {blocks.map((block, index) =>
        block.kind === 'paragraph' ? (
          <Text key={index} variant="bodyLarge" selectable>
            {block.text}
          </Text>
        ) : (
          <View key={index} style={{ gap: theme.space[8] }}>
            {block.lead ? (
              <Text variant="headingTitle" accessibilityRole="header" selectable>
                {block.lead}
              </Text>
            ) : null}
            <View style={{ gap: theme.space[8] }} accessibilityRole="list">
              {block.items.map((item, itemIndex) => (
                <View key={itemIndex} style={[styles.item, { gap: theme.space[12] }]}>
                  <View
                    style={[
                      styles.bullet,
                      {
                        marginTop: bulletTop,
                        marginLeft: theme.space[4],
                        backgroundColor: theme.colors.textPrimary,
                      },
                    ]}
                  />
                  <Text variant="bodyLarge" style={styles.itemText} selectable>
                    {item}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'flex-start' },
  bullet: { width: BULLET, height: BULLET, borderRadius: BULLET / 2 },
  itemText: { flex: 1 },
});
