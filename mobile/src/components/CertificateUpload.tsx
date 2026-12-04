import { Camera, Check, File, RefreshCw, Trash, TriangleAlert, Upload, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppButton } from './AppButton';
import { Icon } from './icons';
import { IconTile } from './IconTile';
import { StatusChip } from './StatusChip';
import { Text } from './Text';

export type CertificateUploadState = 'empty' | 'uploading' | 'attached' | 'failed';

export interface CertificateFile {
  name: string;
  /** Human-readable size ("1.8 MB"). */
  sizeLabel: string;
}

export interface CertificateUploadProps {
  state: CertificateUploadState;
  file?: CertificateFile;
  /** 0..1 while uploading. */
  progress?: number;
  /** Uploaded amount ("1.2 MB") while uploading. */
  uploadedLabel?: string;
  /** Title of the empty state; defaults to the common "Add certificate". */
  title?: string;
  /** Failed state: replaces the default hint after the file name ("The connection dropped at 64 %…"). */
  failedHint?: string;
  /** Attached state: local image shown as the thumbnail; without it a page placeholder is drawn. */
  previewUri?: string;
  /** Attached state: makes the thumbnail open the file. */
  onPreview?: () => void;
  onTakePhoto?: () => void;
  onChooseFile?: () => void;
  onCancel?: () => void;
  /** Attached: trash icon. Failed: the "Remove" text button next to "Try again". */
  onRemove?: () => void;
  onRetry?: () => void;
  testID?: string;
}

const PROGRESS_HEIGHT = 4;
const DASHED = 1;
/** Attached thumbnail and its placeholder page lines (design/screens/leave/certificate-attached). */
const THUMB_WIDTH = 56;
const THUMB_HEIGHT = 72;
const PAGE_LINE_HEIGHT = 4;
const PAGE_LINES = ['100%', '70%', '100%', '50%', '80%'] as const;

/** Certificate upload: empty (dashed outline), uploading (text and bar), attached, failed with retry. */
export function CertificateUpload({
  state,
  file,
  progress = 0,
  uploadedLabel,
  title,
  failedHint,
  previewUri,
  onPreview,
  onTakePhoto,
  onChooseFile,
  onCancel,
  onRemove,
  onRetry,
  testID,
}: CertificateUploadProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const card = {
    borderRadius: theme.radius.card,
    padding: theme.space[16],
    backgroundColor: theme.colors.surfaceDefault,
  };

  if (state === 'empty' || !file) {
    return (
      <View
        testID={testID}
        style={[
          styles.empty,
          card,
          { borderColor: theme.colors.borderStrong, borderWidth: DASHED, gap: theme.space[12] },
        ]}
      >
        <Icon icon={File} size={theme.size.icon} color={theme.colors.textSecondary} />
        <View style={{ gap: theme.space[2] }}>
          <Text variant="bodyStrong" align="center">
            {title ?? t('upload.emptyTitle')}
          </Text>
          <Text variant="labelCaption" color="textSecondary" align="center">
            {t('upload.emptyHint')}
          </Text>
        </View>
        <View style={[styles.row, { gap: theme.space[8], alignSelf: 'stretch' }]}>
          <AppButton
            label={t('upload.takePhoto')}
            icon={Camera}
            variant="secondary"
            size="compact"
            onPress={onTakePhoto}
            style={styles.flex}
            testID={testID ? `${testID}-camera` : undefined}
          />
          <AppButton
            label={t('upload.chooseFile')}
            icon={Upload}
            variant="secondary"
            size="compact"
            onPress={onChooseFile}
            style={styles.flex}
            testID={testID ? `${testID}-file` : undefined}
          />
        </View>
      </View>
    );
  }

  if (state === 'uploading') {
    const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
    return (
      <View
        testID={testID}
        style={[card, styles.bordered, { borderColor: theme.colors.borderDefault, gap: theme.space[12] }]}
      >
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <IconTile icon={File} color="textPrimary" />
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {file.name}
            </Text>
            <Text variant="labelCaption" color="textSecondary">
              {t('upload.progress', { done: uploadedLabel ?? '', total: file.sizeLabel, percent })}
            </Text>
          </View>
          {onCancel ? (
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel={t('upload.cancelUpload')}
              hitSlop={theme.space[12]}
            >
              <Icon icon={X} size={theme.size.icon} color={theme.colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={[styles.track, { backgroundColor: theme.colors.borderDefault }]}
        >
          <View
            style={[styles.track, { width: `${percent}%`, backgroundColor: theme.colors.actionPrimary }]}
          />
        </View>
      </View>
    );
  }

  if (state === 'attached') {
    const thumbFrame = {
      width: THUMB_WIDTH,
      height: THUMB_HEIGHT,
      borderRadius: theme.radius.chip,
      borderColor: theme.colors.borderDefault,
      backgroundColor: theme.colors.surfaceSunken,
    };
    const thumbnail = previewUri ? (
      <Image
        source={{ uri: previewUri }}
        resizeMode="cover"
        style={[styles.thumb, thumbFrame]}
        testID={testID ? `${testID}-preview` : undefined}
      />
    ) : (
      <View
        style={[
          styles.thumb,
          thumbFrame,
          { gap: theme.space[6], paddingVertical: theme.space[12], paddingHorizontal: theme.space[8] },
        ]}
      >
        {PAGE_LINES.map((width, index) => (
          <View
            key={index}
            style={[styles.pageLine, { width, backgroundColor: theme.colors.borderStrong }]}
          />
        ))}
      </View>
    );
    return (
      <View
        testID={testID}
        style={[
          card,
          styles.bordered,
          styles.row,
          { borderColor: theme.colors.borderDefault, gap: theme.space[12] },
        ]}
      >
        {onPreview ? (
          <Pressable
            onPress={onPreview}
            accessibilityRole="button"
            accessibilityLabel={t('upload.preview', { name: file.name })}
            testID={testID ? `${testID}-open` : undefined}
          >
            {thumbnail}
          </Pressable>
        ) : (
          thumbnail
        )}
        <View style={[styles.flex, { gap: theme.space[4] }]}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {file.name}
          </Text>
          <Text variant="labelCaption" color="textSecondary">
            {file.sizeLabel}
          </Text>
          <StatusChip tone="success" icon={Check} label={t('upload.uploaded')} />
        </View>
        {onRemove ? (
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={t('upload.remove')}
            style={[styles.iconTarget, { width: theme.size.touchMinimum, height: theme.size.touchMinimum }]}
          >
            <Icon icon={Trash} size={theme.size.icon} color={theme.colors.textPrimary} />
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={[card, styles.bordered, { borderColor: theme.colors.statusDanger, gap: theme.space[12] }]}
    >
      <View style={[styles.row, { gap: theme.space[12], alignItems: 'flex-start' }]}>
        <IconTile icon={TriangleAlert} background="statusDangerSubtle" color="statusDangerText" />
        <View style={styles.flex}>
          <Text variant="titleRow">{t('upload.failed')}</Text>
          <Text variant="labelCaption" color="textSecondary">
            {`${file.name} · ${failedHint ?? t('upload.failedHint')}`}
          </Text>
        </View>
      </View>
      {onRetry || onRemove ? (
        <View style={[styles.row, { gap: theme.space[8] }]}>
          {onRetry ? (
            <AppButton
              label={t('actions.retry')}
              icon={RefreshCw}
              variant="secondary"
              size="compact"
              onPress={onRetry}
              style={styles.flex}
              testID={testID ? `${testID}-retry` : undefined}
            />
          ) : null}
          {onRemove ? (
            <AppButton
              label={t('actions.remove')}
              variant="destructive-text"
              size="compact"
              fullWidth={false}
              onPress={onRemove}
              testID={testID ? `${testID}-remove` : undefined}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', borderStyle: 'dashed' },
  bordered: { borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  track: { height: PROGRESS_HEIGHT, borderRadius: PROGRESS_HEIGHT / 2, overflow: 'hidden' },
  iconTarget: { alignItems: 'center', justifyContent: 'center' },
  thumb: { borderWidth: 1, overflow: 'hidden' },
  pageLine: { height: PAGE_LINE_HEIGHT, borderRadius: PAGE_LINE_HEIGHT / 2 },
});
