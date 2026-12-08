import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export default function AuthLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.backgroundApp },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="login" />
      {/* The forced change is left only by changing the password or logging out. */}
      <Stack.Screen name="change-password" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
