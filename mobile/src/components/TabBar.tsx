import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Calendar, Clock, House, User } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motion, MOTION_CURVE, useTheme, withWeight } from '@/theme';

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
 * Left edge of the indicator under tab `index` of `count` equal tabs, centred in the tab. `width` is the
 * bar's width and `padding` its horizontal padding on each side.
 */
export function indicatorOffset(width: number, padding: number, count: number, index: number): number {
  const tabWidth = (width - 2 * padding) / count;
  return padding + index * tabWidth + (tabWidth - INDICATOR_WIDTH) / 2;
}

/**
 * Bottom navigation: 56 px plus the bottom inset on the card surface. The active tab shows its icon and
 * label in the ink colour, the label at 600, and a short accent indicator on the top edge, so the state
 * never rests on colour alone. The indicator slides to the new tab in 200 ms; with reduce motion it moves
 * at once. It is one view that only moves (never recoloured): on Android, recolouring a rounded view on a
 * tab switch drew it with square corners.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);

  const tabs = state.routes.filter((route) => isTabKey(route.name));
  const focusedKey = state.routes[state.index]?.key;
  const focusedIndex = tabs.findIndex((route) => route.key === focusedKey);
  const target =
    width > 0 && focusedIndex >= 0 ? indicatorOffset(width, theme.space[8], tabs.length, focusedIndex) : null;

  const indicatorX = useSharedValue(target ?? 0);
  const placed = useRef(false);
  useEffect(() => {
    if (target === null) return;
    if (!placed.current || reduceMotion) {
      // First placement (and reduce motion): no slide in from the left edge.
      placed.current = true;
      indicatorX.set(target);
      return;
    }
    indicatorX.set(withTiming(target, { duration: motion.standard, easing: Easing.bezier(...MOTION_CURVE) }));
  }, [target, reduceMotion, indicatorX]);
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: indicatorX.get() }] }));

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
      testID="tab-bar"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {target !== null ? (
        <Animated.View
          testID="tab-indicator"
          pointerEvents="none"
          style={[
            styles.indicator,
            { backgroundColor: theme.colors.accentDefault, borderRadius: INDICATOR_HEIGHT / 2 },
            indicatorStyle,
          ]}
        />
      ) : null}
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
    left: 0,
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
