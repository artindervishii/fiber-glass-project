import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export default function ProfileStackLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.backgroundApp } }}
    />
  );
}
