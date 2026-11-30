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

/** Grouped list card from the profile and notification screens: rows separated by 1 px dividers. */
export function ListGroup({ children, title, style, testID }: ListGroupProps) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ gap: theme.space[8] }, style]} testID={testID}>
      {title ? (
        <Text
          variant="labelGroup"
          color="textTertiary"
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
            paddingVertical: theme.space[2],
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
