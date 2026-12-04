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

const INDICATOR_WIDTH = 32;
const INDICATOR_HEIGHT = 3;
const BADGE = 18;

function isTabKey(name: string): name is TabKey {
  return name in TABS;
}

/**
 * Bottom navigation: 56 px plus the bottom inset on the card surface. The active tab shows its icon and
 * label in the ink colour, the label at 600, and a short accent indicator on the top edge, so the state
 * never rests on colour alone. Tabs switch instantly.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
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
            {focused ? (
              // Mounted only on the focused tab: on Android, recolouring a rounded view on a tab switch
              // drew it with square corners.
              <View
                testID={`tab-${route.name}-indicator`}
                style={[
                  styles.indicator,
                  { backgroundColor: theme.colors.accentDefault, borderRadius: INDICATOR_HEIGHT / 2 },
                ]}
              />
            ) : null}
            <View>
              <Icon
                icon={tab.icon}
                size={theme.size.icon}
                color={focused ? theme.colors.textPrimary : theme.colors.textTertiary}
              />
              {badge !== undefined ? (
                <View
                  style={[
                    styles.badge,
                    {
                      top: -theme.space[6],
                      left: theme.size.icon - theme.space[8],
                      paddingHorizontal: theme.space[4],
                      backgroundColor: theme.colors.statusDanger,
                    },
                  ]}
                >
                  <Text variant="labelBadge" color="statusOnDanger" maxFontSizeMultiplier={1}>
                    {String(badge)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              variant="labelTab"
              color={focused ? 'textPrimary' : 'textTertiary'}
              numberOfLines={1}
              style={focused ? withWeight('labelTab', 600) : null}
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
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    position: 'absolute',
    top: -1,
    alignSelf: 'center',
    width: INDICATOR_WIDTH,
    height: INDICATOR_HEIGHT,
  },
  badge: {
    position: 'absolute',
    minWidth: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
