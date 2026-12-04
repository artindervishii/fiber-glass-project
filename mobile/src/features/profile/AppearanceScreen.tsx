import { useRouter } from 'expo-router';
import { Moon, Smartphone, Sun } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon, ListGroup, RadioRow, Screen, ScreenHeader, type LucideIcon } from '@/components';
import { useTheme, useThemePreferenceStore, type ThemePreference } from '@/theme';

const OPTIONS: {
  value: ThemePreference;
  icon: LucideIcon;
  caption: 'lightCaption' | 'darkCaption' | 'systemCaption';
}[] = [
  { value: 'light', icon: Sun, caption: 'lightCaption' },
  { value: 'dark', icon: Moon, caption: 'darkCaption' },
  { value: 'system', icon: Smartphone, caption: 'systemCaption' },
];

/** Profile › Appearance (design/screens/profile/appearance). The choice applies at once and is remembered. */
export function AppearanceScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation(['profile', 'common']);
  const preference = useThemePreferenceStore((s) => s.preference);
  const setPreference = useThemePreferenceStore((s) => s.setPreference);

  return (
    <Screen header={<ScreenHeader title={t('profile:appearance.title')} onBack={() => router.back()} />}>
      <View accessibilityRole="radiogroup">
        <ListGroup>
          {OPTIONS.map((option) => (
            <RadioRow
              key={option.value}
              testID={`appearance-${option.value}`}
              label={t(`common:appearance.${option.value}`)}
              caption={t(`profile:appearance.${option.caption}`)}
              selected={preference === option.value}
              onPress={() => setPreference(option.value)}
              leading={
                <Icon icon={option.icon} size={theme.size.iconMd} color={theme.colors.textSecondary} />
              }
            />
          ))}
        </ListGroup>
      </View>
    </Screen>
  );
}
