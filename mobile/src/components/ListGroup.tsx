import { Children, createContext, Fragment, isValidElement, useContext, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { Text } from './Text';

const GroupContext = createContext(false);

/** True inside a ListGroup: rows drop their own card chrome. */
export function useInListGroup(): boolean {
  return useContext(GroupContext);
}

export interface ListGroupProps {
  children: ReactNode;
  /** Section label above the card ("Settings", "Today · 3 new"). */
  title?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Grouped list: a section label, then one card (1 px outline, radius 12) with rows separated by 1 px dividers
 * inset to the row padding. Rows inside drop their own card chrome and press edge to edge.
 */
export function ListGroup({ children, title, style, testID }: ListGroupProps) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ gap: theme.space[8] }, style]} testID={testID}>
      {title ? (
        <Text
          variant="labelGroup"
          color="textSecondary"
          style={{ paddingHorizontal: theme.space[4] }}
          accessibilityRole="header"
        >
          {title}
        </Text>
      ) : null}
      <View
        style={[
          styles.card,
          {
            borderRadius: theme.radius.card,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surfaceDefault,
            paddingHorizontal: theme.space[16],
          },
        ]}
      >
        <GroupContext.Provider value>
          {rows.map((row, index) => (
            <Fragment key={row.key ?? index}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: theme.colors.borderDefault }]} />
              ) : null}
              {row}
            </Fragment>
          ))}
        </GroupContext.Provider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  divider: { height: 1 },
});
