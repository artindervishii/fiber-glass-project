import { FileText, Image as ImageIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { BottomSheet, ListGroup, SettingsRow } from '@/components';

export interface FileSourceSheetProps {
  visible: boolean;
  onClose: () => void;
  onPhotos: () => void;
  onFiles: () => void;
}

/** "Upload file": photo library or the files app (PDF or photo). */
export function FileSourceSheet({ visible, onClose, onPhotos, onFiles }: FileSourceSheetProps) {
  const { t } = useTranslation('leave');
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('certificate.sourceTitle')}
      testID="certificate-source"
    >
      <ListGroup>
        <SettingsRow
          icon={ImageIcon}
          label={t('certificate.sourcePhotos')}
          caption={t('certificate.sourcePhotosCaption')}
          onPress={onPhotos}
          testID="certificate-source-photos"
        />
        <SettingsRow
          icon={FileText}
          label={t('certificate.sourceFiles')}
          caption={t('certificate.sourceFilesCaption')}
          onPress={onFiles}
          testID="certificate-source-files"
        />
      </ListGroup>
    </BottomSheet>
  );
}
