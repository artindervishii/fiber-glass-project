import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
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
