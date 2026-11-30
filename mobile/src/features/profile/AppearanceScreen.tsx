import { useRouter } from 'expo-router';
import { Moon, Smartphone, Sun } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  haptics,
  Icon,
  ListGroup,
  RadioRow,
  Screen,
  ScreenHeader,
  Text,
  type LucideIcon,
} from '@/components';
import { palettes, useTheme, useThemePreferenceStore, type Palette, type ThemePreference } from '@/theme';

const PREVIEW_WIDTH = 84;
const PREVIEW_HEIGHT = 116;
const PREVIEW_RADIUS = 10;
const BAR_RADIUS = 4;
const CARD_RADIUS = 14;
const RADIO = 24;
const RADIO_DOT = 12;

/** Miniature screen in a theme's own colours (drawn on the appearance screen). */
function MiniScreen({ palette }: { palette: Palette }) {
  return (
    <View
      style={[styles.mini, { backgroundColor: palette.backgroundApp, borderColor: palette.borderDefault }]}
    >
      <View
        style={[
          styles.miniHero,
          { backgroundColor: palette.surfaceBrand, borderColor: palette.borderDefault },
        ]}
      />
      <View style={[styles.miniLine, styles.miniLineShort, { backgroundColor: palette.borderDefault }]} />
      <View style={[styles.miniLine, { backgroundColor: palette.borderDefault }]} />
      <View style={[styles.miniButton, { backgroundColor: palette.statusSuccess }]} />
    </View>
  );
}

function SystemPreview() {
  return (
    <View style={[styles.mini, styles.split, { borderColor: palettes.light.borderDefault }]}>
      <View style={[styles.half, { backgroundColor: palettes.light.backgroundApp }]} />
      <View style={[styles.half, { backgroundColor: palettes.dark.backgroundApp }]} />
    </View>
  );
}

interface OptionCardProps {
  value: ThemePreference;
  label: string;
  selected: boolean;
  onSelect: (value: ThemePreference) => void;
}

function OptionCard({ value, label, selected, onSelect }: OptionCardProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        if (!selected) haptics.selection();
        onSelect(value);
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={label}
      testID={`appearance-${value}`}
      style={[
        styles.card,
        {
          borderRadius: CARD_RADIUS,
          paddingVertical: theme.space[12],
          gap: theme.space[8],
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? theme.colors.borderFocus : theme.colors.borderStrong,
          backgroundColor: selected ? theme.colors.accentSubtle : theme.colors.surfaceDefault,
        },
      ]}
    >
      {value === 'system' ? <SystemPreview /> : <MiniScreen palette={palettes[value]} />}
      <Text variant="labelControl" numberOfLines={1}>
        {label}
      </Text>
      <View
        style={[
          styles.radio,
          { borderColor: selected ? theme.colors.borderFocus : theme.colors.borderStrong },
        ]}
      >
        {selected ? (
          <View style={[styles.radioDot, { backgroundColor: theme.colors.accentDefault }]} />
        ) : null}
      </View>
    </Pressable>
  );
}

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
      <View style={[styles.cards, { gap: theme.space[8] + theme.space[2] }]} accessibilityRole="radiogroup">
        {OPTIONS.map((option) => (
          <OptionCard
            key={option.value}
            value={option.value}
            label={t(`common:appearance.${option.value}`)}
            selected={preference === option.value}
            onSelect={setPreference}
          />
        ))}
      </View>
      <ListGroup>
        {OPTIONS.map((option) => (
          <RadioRow
            key={option.value}
            label={t(`common:appearance.${option.value}`)}
            caption={t(`profile:appearance.${option.caption}`)}
            selected={preference === option.value}
            onPress={() => setPreference(option.value)}
            leading={<Icon icon={option.icon} size={theme.size.icon} color={theme.colors.textSecondary} />}
          />
        ))}
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row' },
  card: { flex: 1, alignItems: 'center' },
  mini: {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    borderRadius: PREVIEW_RADIUS,
    borderWidth: 1,
    padding: 9,
    gap: 6,
    overflow: 'hidden',
  },
  miniHero: { height: 36, borderRadius: BAR_RADIUS, borderWidth: StyleSheet.hairlineWidth },
  miniLine: { height: 8, borderRadius: BAR_RADIUS },
  miniLineShort: { width: '70%' },
  miniButton: { height: 18, borderRadius: BAR_RADIUS, marginTop: 'auto' },
  split: { flexDirection: 'row', padding: 0, gap: 0 },
  half: { flex: 1 },
  radio: {
    width: RADIO,
    height: RADIO,
    borderRadius: RADIO / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: RADIO_DOT, height: RADIO_DOT, borderRadius: RADIO_DOT / 2 },
});
