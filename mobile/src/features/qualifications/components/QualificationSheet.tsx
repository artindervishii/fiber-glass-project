import { FileText } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { useErrorMessage } from '@/api';
import { AppButton, BottomSheet, showToast, StatusChip, Text } from '@/components';
import { openProtectedFile } from '@/features/briefings/protectedFile';
import { DetailRow } from '@/features/hours/components/DetailRow';
import type { Language } from '@/i18n';
import { formatDate, parseLocalDate } from '@/i18n/format';
import { useTheme } from '@/theme';

import { expiryText, qualificationChip } from '../presentation';
import type { QualificationResponse } from '../types';

export interface QualificationSheetProps {
  item: QualificationResponse | null;
  visible: boolean;
  language?: Language;
  onClose: () => void;
}

/** Details of one record: dates, certificate number, issuer, notes and the certificate file. */
export function QualificationSheet({ item, visible, language, onClose }: QualificationSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('qualifications');
  const describeError = useErrorMessage();
  const [opening, setOpening] = useState(false);

  const openCertificate = async () => {
    if (!item?.documentId) return;
    setOpening(true);
    try {
      await openProtectedFile({
        path: `/api/v1/documents/${item.documentId}/content`,
        fileName: item.type.name,
      });
    } catch (error) {
      showToast({ tone: 'error', message: describeError(error) });
    } finally {
      setOpening(false);
    }
  };

  const chip = item ? qualificationChip(item.status, language) : null;
  const expiry = item ? expiryText(item, { language }) : null;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={item?.type.name}
      testID="qualification-sheet"
      footer={
        item?.documentId ? (
          <AppButton
            label={t('details.openCertificate')}
            icon={FileText}
            onPress={openCertificate}
            loading={opening}
            testID="qualification-open-certificate"
          />
        ) : undefined
      }
    >
      {item && chip && expiry ? (
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: theme.space[12] }}>
          <View style={{ gap: theme.space[6] }}>
            <StatusChip label={chip.label} tone={chip.tone} icon={chip.icon} />
            {expiry.days ? (
              <Text variant="numeralBody" color="textSecondary">
                {expiry.days}
              </Text>
            ) : null}
          </View>
          <View>
            <DetailRow
              label={t('details.issuedOn')}
              value={formatDate(parseLocalDate(item.issuedOn), language)}
            />
            <DetailRow
              label={t('details.expiresOn')}
              value={item.expiresOn ? formatDate(parseLocalDate(item.expiresOn), language) : t('expiry.none')}
            />
            {item.certificateNumber ? (
              <DetailRow label={t('details.certificateNumber')} value={item.certificateNumber} />
            ) : null}
            {item.issuer ? <DetailRow label={t('details.issuer')} value={item.issuer} /> : null}
          </View>
          {item.notes ? (
            <View style={{ gap: theme.space[4] }}>
              <Text variant="labelField">{t('details.notes')}</Text>
              <Text variant="bodyDefault" color="textSecondary">
                {item.notes}
              </Text>
            </View>
          ) : null}
          {item.documentId ? null : (
            <Text variant="bodySmall" color="textSecondary">
              {t('details.noCertificate')}
            </Text>
          )}
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}
