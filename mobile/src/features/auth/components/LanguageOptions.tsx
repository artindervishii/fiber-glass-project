import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ListGroup, RadioRow, Text } from '@/components';
import { currentLanguage, setAppLanguage, type Language } from '@/i18n';
import { useTheme, withWeight } from '@/theme';

/** Order as drawn: by native name (Deutsch, English, Shqip). */
const ORDER: readonly Language[] = ['de', 'en', 'sq'];
const TILE = 40;

function CodeTile({ language, selected }: { language: Language; selected: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.tile,
        {
          borderRadius: theme.radius.control - theme.space[2],
          backgroundColor: selected ? theme.colors.accentSubtle : theme.colors.surfaceSunken,
        },
      ]}
    >
      <Text
        variant="labelSection"
        color={selected ? 'textAccentOnSubtle' : 'textSecondary'}
        style={withWeight('labelSection', 700)}
      >
        {language.toUpperCase()}
      </Text>
    </View>
  );
}

/**
 * Language choice used on the login sheet and the profile Language screen: the change applies at once
 * and is remembered (`setAppLanguage`).
 */
export function LanguageOptions({ onChanged }: { onChanged?: (language: Language) => void }) {
  const { t } = useTranslation('common');
  const selected = currentLanguage();
  const choose = (language: Language) => {
    setAppLanguage(language).then(
      () => onChanged?.(language),
      (error: unknown) => console.error('Changing the language failed', error),
    );
  };
  return (
    <ListGroup>
      {ORDER.map((language) => (
        <RadioRow
          key={language}
          label={t(`language.${language}`)}
          caption={t(`languageName.${language}`)}
          selected={language === selected}
          onPress={() => choose(language)}
          leading={<CodeTile language={language} selected={language === selected} />}
          testID={`language-${language}`}
        />
      ))}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center' },
});
