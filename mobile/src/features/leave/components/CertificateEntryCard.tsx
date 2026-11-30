import { useTranslation } from 'react-i18next';

import { useErrorMessage } from '@/api';
import { CertificateUpload, showToast } from '@/components';
import { isLanguage } from '@/i18n';

import type { QueueEntry } from '../certificates/certificateQueue';
import { formatFileSize, isPdf } from '../certificates/fileRules';
import { useUploadProgress } from '../certificates/hooks';
import { previewLocalFile } from '../certificates/viewer';

export interface CertificateEntryCardProps {
  entry: QueueEntry;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
}

/** One queued certificate: uploading with progress, uploaded, or failed with retry (leave/uploading…). */
export function CertificateEntryCard({ entry, onRetry, onRemove }: CertificateEntryCardProps) {
  const { t, i18n } = useTranslation(['leave', 'errors']);
  const message = useErrorMessage();
  const language = isLanguage(i18n.language) ? i18n.language : 'en';
  const progress = useUploadProgress(entry.id);
  const size = formatFileSize(entry.sizeBytes, language);
  const pdf = isPdf(entry.mimeType);
  const testID = `certificate-${entry.status}`;

  if (entry.status === 'uploaded') {
    return (
      <CertificateUpload
        state="attached"
        file={{
          name: entry.name,
          sizeLabel: `${t(pdf ? 'leave:certificate.kindPdf' : 'leave:certificate.kindPhoto')} · ${size}`,
        }}
        previewUri={pdf ? undefined : entry.uri}
        onPreview={() =>
          previewLocalFile(entry.uri, entry.mimeType).catch((error: unknown) =>
            showToast({ tone: 'error', message: message(error) }),
          )
        }
        onRemove={() => onRemove(entry.id)}
        testID={testID}
      />
    );
  }
  if (entry.status === 'failed') {
    const code = entry.errorCode;
    // A refused file says why; anything else (no signal, server trouble) is kept and sent later.
    const hint =
      code === 'DOCUMENT_TOO_LARGE' || code === 'DOCUMENT_TYPE_NOT_ALLOWED'
        ? t(`errors:code.${code}`)
        : t('leave:certificate.failedKept');
    return (
      <CertificateUpload
        state="failed"
        file={{ name: entry.name, sizeLabel: size }}
        failedHint={hint}
        onRetry={() => onRetry(entry.id)}
        onRemove={() => onRemove(entry.id)}
        testID={testID}
      />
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
