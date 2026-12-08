import { Tabs } from 'expo-router/js-tabs';
import { useReducedMotion } from 'react-native-reanimated';

import { TabBar, tabTransition } from '@/components';
import { SplashReveal } from '@/features/splash';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Tabs
      tabBar={(props) => (
        <SplashReveal track="homeTabBar">
          <TabBar {...props} />
        </SplashReveal>
      )}
      screenOptions={{
        headerShown: false,
        ...tabTransition(reduceMotion),
        sceneStyle: { backgroundColor: theme.colors.backgroundApp },
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="hours" />
      <Tabs.Screen name="leave" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
