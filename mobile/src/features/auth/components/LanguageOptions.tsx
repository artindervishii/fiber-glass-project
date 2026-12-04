import { useTranslation } from 'react-i18next';

import { ListGroup, RadioRow } from '@/components';
import { currentLanguage, setAppLanguage, type Language } from '@/i18n';

/** Order as drawn: by native name (Deutsch, English, Shqip). */
const ORDER: readonly Language[] = ['de', 'en', 'sq'];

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
      {ORDER.map((language) => {
        const label = t(`language.${language}`);
        const name = t(`languageName.${language}`);
        return (
          <RadioRow
            key={language}
            label={label}
            // The name in the current language, unless it would repeat the label ("Deutsch / Deutsch").
            caption={name === label ? undefined : name}
            selected={language === selected}
            onPress={() => choose(language)}
            testID={`language-${language}`}
          />
        );
      })}
    </ListGroup>
  );
}
