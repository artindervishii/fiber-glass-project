import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { useErrorMessage } from '@/api';
import { haptics, showToast } from '@/components';

import { CertificateFileError } from './certificateQueue';
import { checkFile, type PickedFile } from './fileRules';
import { chooseDocument, choosePhoto, PickerPermissionError, takePhoto } from './pickers';

/**
 * Camera, photo library and files for a certificate, with the checks and messages around them. The
 * picked file goes to `onPicked` (which queues it); type and size are checked before anything else.
 */
export function useCertificatePicker(onPicked: (file: PickedFile) => Promise<unknown>) {
  const { t } = useTranslation(['leave', 'errors']);
  const message = useErrorMessage();
  const [sourceSheet, setSourceSheet] = useState(false);

  const handle = useCallback(
    async (pick: () => Promise<PickedFile | null>) => {
      try {
        const file = await pick();
        if (!file) return;
        const problem = checkFile(file);
        if (problem) throw new CertificateFileError(problem);
        await onPicked(file);
        haptics.success();
      } catch (error) {
        haptics.warning();
        if (error instanceof PickerPermissionError) {
          showToast({
            tone: 'error',
            message: t(
              error.source === 'camera'
                ? 'leave:certificate.cameraDenied'
                : 'leave:certificate.libraryDenied',
            ),
            action: {
              label: t('leave:certificate.openSettings'),
              onPress: () => void Linking.openSettings(),
            },
          });
        } else if (error instanceof CertificateFileError) {
          showToast({ tone: 'error', message: t(`errors:code.${error.code}`) });
        } else {
          showToast({ tone: 'error', message: message(error) });
        }
      }
    },
    [onPicked, t, message],
  );

  return {
    takePhoto: () => void handle(takePhoto),
    chooseFile: () => setSourceSheet(true),
    sourceSheet: {
      visible: sourceSheet,
      onClose: () => setSourceSheet(false),
      onPhotos: () => {
        setSourceSheet(false);
        void handle(choosePhoto);
      },
      onFiles: () => {
        setSourceSheet(false);
        void handle(chooseDocument);
      },
    },
  };
}
