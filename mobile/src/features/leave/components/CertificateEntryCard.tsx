import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppButton, CertificateUpload } from '@/components';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import type { QueueEntry } from '../certificates/certificateQueue';
import { formatFileSize, isPdf } from '../certificates/fileRules';
import { useUploadProgress } from '../certificates/hooks';

export interface CertificateEntryCardProps {
  entry: QueueEntry;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
}

/** One queued certificate: uploading with progress, uploaded, or failed with retry (leave/uploading…). */
export function CertificateEntryCard({ entry, onRetry, onRemove }: CertificateEntryCardProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('leave');
  const language = isLanguage(i18n.language) ? i18n.language : 'en';
  const progress = useUploadProgress(entry.id);
  const size = formatFileSize(entry.sizeBytes, language);
  const kind = t(isPdf(entry.mimeType) ? 'certificate.kindPdf' : 'certificate.kindPhoto');
  const testID = `certificate-${entry.status}`;

  if (entry.status === 'uploaded') {
    return (
      <CertificateUpload
        state="attached"
        file={{ name: entry.name, sizeLabel: `${kind} · ${size}` }}
        onRemove={() => onRemove(entry.id)}
        testID={testID}
      />
    );
  }
  if (entry.status === 'failed') {
    return (
      <View style={{ gap: theme.space[4] }}>
        <CertificateUpload
          state="failed"
          file={{ name: entry.name, sizeLabel: size }}
          onRetry={() => onRetry(entry.id)}
          testID={testID}
        />
        <AppButton
          label={t('certificate.remove')}
          variant="text"
          size="compact"
          onPress={() => onRemove(entry.id)}
          testID="certificate-remove"
        />
      </View>
    );
  }
  return (
    <CertificateUpload
      state="uploading"
      file={{ name: entry.name, sizeLabel: size }}
      progress={progress}
      uploadedLabel={formatFileSize(entry.sizeBytes * progress, language)}
      onCancel={() => onRemove(entry.id)}
      testID={testID}
    />
  );
}
