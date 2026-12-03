import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Calendar, Clock, House, User } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, withWeight } from '@/theme';

import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

export type TabKey = 'index' | 'hours' | 'leave' | 'profile';

const TABS: Record<
  TabKey,
  { icon: LucideIcon; label: 'tabs.home' | 'tabs.hours' | 'tabs.leave' | 'tabs.profile' }
> = {
  index: { icon: House, label: 'tabs.home' },
  hours: { icon: Clock, label: 'tabs.hours' },
  leave: { icon: Calendar, label: 'tabs.leave' },
  profile: { icon: User, label: 'tabs.profile' },
};

const PILL_WIDTH = 60;
const PILL_HEIGHT = 32;
const PILL_RADIUS = 10;

function isTabKey(name: string): name is TabKey {
  return name in TABS;
}

/** Bottom navigation (handoff 2 "Tab bar"): 54 px plus the bottom inset, active pill, tabs switch instantly. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          paddingTop: theme.space[8],
          paddingHorizontal: theme.space[8],
          paddingBottom: insets.bottom,
          minHeight: theme.size.tabBar + insets.bottom,
          backgroundColor: theme.colors.surfaceDefault,
          borderTopColor: theme.colors.borderDefault,
        },
      ]}
      accessibilityRole="tablist"
    >
      {state.routes.map((route, index) => {
        if (!isTabKey(route.name)) return null;
        const tab = TABS[route.name];
        const focused = state.index === index;
        const label = t(tab.label);
        const badge = descriptors[route.key]?.options.tabBarBadge;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            testID={`tab-${route.name}`}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                haptics.light();
                navigateToTab(route.key);
              }
            }}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            style={[styles.tab, { gap: theme.space[2], minHeight: theme.size.tabBar }]}
          >
            <View style={styles.pill} collapsable={false}>
              {focused ? (
                // Its own view, mounted with the radius: on Android, changing the background colour of
                // a rounded view on a tab switch drew the active pill with square corners.
                <View
                  testID={`tab-${route.name}-pill`}
                  style={[styles.pillFill, { backgroundColor: theme.colors.navigationActivePill }]}
                />
              ) : null}
              <Icon
                icon={tab.icon}
                size={theme.size.icon}
                color={focused ? theme.colors.navigationActiveIcon : theme.colors.textTertiary}
              />
              {badge !== undefined ? (
                <View style={[styles.badge, { backgroundColor: theme.colors.statusDanger }]}>
                  <Text variant="labelBadge" color="textOnBrand">
                    {String(badge)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              variant="labelTab"
              color={focused ? 'textPrimary' : 'textTertiary'}
              numberOfLines={1}
              style={focused ? withWeight('labelTab', 700) : null}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center' },
  pill: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: PILL_RADIUS,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
