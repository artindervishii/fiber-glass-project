import {
  Camera,
  CircleCheck,
  Eye,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Plus,
  Upload,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton, Card, Icon, IconTile, Text } from '@/components';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { formatFileSize, isPdf } from '../certificates/fileRules';
import type { LeaveDocument } from '../types';

/** "Certificate still needed" with the hand-in date and the two ways to add it (field/certificate-missing). */
export function CertificateNeededCard({
  dueOn,
  onTakePhoto,
  onChooseFile,
}: {
  dueOn: string | null;
  onTakePhoto: () => void;
  onChooseFile: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('leave');
  return (
    <View
      testID="certificate-needed"
      style={{
        backgroundColor: theme.colors.statusWarningSubtle,
        borderRadius: theme.radius.card,
        padding: theme.space[16],
        gap: theme.space[12],
      }}
    >
      <View style={[styles.row, { gap: theme.space[12], alignItems: 'flex-start' }]}>
        <Icon icon={FileIcon} size={theme.size.icon} color={theme.colors.statusWarningText} />
        <View style={styles.flex}>
          <Text variant="titleBanner">{t('certificate.neededTitle')}</Text>
          <Text variant="bodySmall" color="textSecondary">
            {dueOn ? t('certificate.neededBodyDue', { date: dueOn }) : t('certificate.neededBody')}
          </Text>
        </View>
      </View>
      <View style={[styles.row, { gap: theme.space[8] }]}>
        <AppButton
          label={t('certificate.takePhoto')}
          icon={Camera}
          variant="secondary"
          size="compact"
          onPress={onTakePhoto}
          style={styles.flex}
          testID="certificate-needed-camera"
        />
        <AppButton
          label={t('certificate.uploadFile')}
          icon={Upload}
          variant="secondary"
          size="compact"
          onPress={onChooseFile}
          style={styles.flex}
          testID="certificate-needed-file"
        />
      </View>
    </View>
  );
}

/** One server document with its type, size and a view button. */
function DocumentRow({
  document,
  onView,
}: {
  document: LeaveDocument;
  onView: (document: LeaveDocument) => void;
}) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('leave');
  const language = isLanguage(i18n.language) ? i18n.language : 'en';
  const pdf = isPdf(document.contentType);
  const caption = `${t(pdf ? 'certificate.kindPdf' : 'certificate.kindPhoto')} · ${formatFileSize(document.sizeBytes, language)}`;
  return (
    <View style={[styles.row, { gap: theme.space[12] }]} testID={`document-${document.id}`}>
      <IconTile icon={pdf ? FileText : ImageIcon} size={48} background="surfaceDefault" color="textPrimary" />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {document.fileName}
        </Text>
        <Text variant="labelCaption" color="textTertiary">
          {caption}
        </Text>
      </View>
      <Pressable
        onPress={() => onView(document)}
        accessibilityRole="button"
        accessibilityLabel={t('certificate.view', { name: document.fileName })}
        style={[styles.center, { width: theme.size.touchMinimum, height: theme.size.touchMinimum }]}
        testID={`document-view-${document.id}`}
      >
        <Icon icon={Eye} size={theme.size.icon} color={theme.colors.textPrimary} />
      </Pressable>
    </View>
  );
}

/**
 * Documents on the request. While the request is pending a fresh hand-in is confirmed in green with who
 * it went to, Retake and "Add page" (field/certificate-added); later it is a plain attachment card
 * (leave/details-sick-leave).
 */
export function DocumentsCard({
  documents,
  confirmed,
  sentCaption,
  onView,
  onRetake,
  onAddPage,
}: {
  documents: readonly LeaveDocument[];
  confirmed: boolean;
  /** "Sent to Markus Vogel today at 18:41." */
  sentCaption?: string;
  onView: (document: LeaveDocument) => void;
  /** Opens the camera for a new photo; offered when the newest document is a photo. */
  onRetake?: () => void;
  onAddPage?: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('leave');
  const rows = documents.map((document) => (
    <DocumentRow key={document.id} document={document} onView={onView} />
  ));
  if (!confirmed) {
    return (
      <Card testID="leave-documents">
        <View style={{ gap: theme.space[12] }}>
          <Text variant="labelGroup" color="textTertiary">
            {t('details.attachment', { count: documents.length })}
          </Text>
          {rows}
        </View>
      </Card>
    );
  }
  return (
    <View
      testID="certificate-received"
      style={{
        backgroundColor: theme.colors.statusSuccessSubtle,
        borderRadius: theme.radius.card,
        padding: theme.space[16],
        gap: theme.space[12],
      }}
    >
      <View style={[styles.row, { gap: theme.space[12], alignItems: 'flex-start' }]}>
        <Icon icon={CircleCheck} size={theme.size.icon} color={theme.colors.statusSuccessText} />
        <View style={styles.flex}>
          <Text variant="titleBanner">{t('certificate.receivedTitle')}</Text>
          {sentCaption ? (
            <Text variant="bodySmall" color="textSecondary" testID="certificate-sent">
              {sentCaption}
            </Text>
          ) : null}
        </View>
      </View>
      {rows}
      {onRetake || onAddPage ? (
        <View style={[styles.row, { gap: theme.space[8] }]}>
          {onRetake ? (
            <AppButton
              label={t('certificate.retake')}
              icon={Camera}
              variant="secondary"
              size="compact"
              onPress={onRetake}
              style={styles.flex}
              testID="certificate-retake"
            />
          ) : null}
          {onAddPage ? (
            <AppButton
              label={t('certificate.addPageShort')}
              icon={Plus}
              variant="secondary"
              size="compact"
              onPress={onAddPage}
              style={styles.flex}
              testID="certificate-add-page"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
