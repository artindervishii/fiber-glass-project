import { useTranslation } from 'react-i18next';

import { BottomSheet, ListGroup, RadioRow } from '@/components';
import { currentLanguage, LANGUAGES, setAppLanguage, type Language } from '@/i18n';

interface LanguageSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Language choice on the login screen; the change applies at once and is remembered. */
export function LanguageSheet({ visible, onClose }: LanguageSheetProps) {
  const { t } = useTranslation(['auth', 'common']);
  const selected = currentLanguage();
  const choose = (language: Language) => {
    void setAppLanguage(language).then(onClose, (error: unknown) => {
      console.error('Changing the language failed', error);
    });
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('auth:language.title')}
      subtitle={t('auth:language.subtitle')}
      testID="language-sheet"
    >
      <ListGroup>
        {LANGUAGES.map((language) => (
          <RadioRow
            key={language}
            label={t(`common:language.${language}`)}
            selected={language === selected}
            onPress={() => choose(language)}
            testID={`language-${language}`}
          />
        ))}
      </ListGroup>
    </BottomSheet>
  );
}
