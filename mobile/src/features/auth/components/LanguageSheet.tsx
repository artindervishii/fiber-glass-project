import { useTranslation } from 'react-i18next';

import { BottomSheet, Text } from '@/components';

import { LanguageOptions } from './LanguageOptions';

interface LanguageSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Language sheet on the login screen (design/screens/login/language). */
export function LanguageSheet({ visible, onClose }: LanguageSheetProps) {
  const { t } = useTranslation('auth');
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('language.title')} testID="language-sheet">
      <LanguageOptions onChanged={onClose} />
      <Text variant="labelCaption" color="textTertiary">
        {t('language.footnote')}
      </Text>
    </BottomSheet>
  );
}
