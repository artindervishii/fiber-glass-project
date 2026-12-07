import { Camera, ImagePlus } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { useErrorMessage } from '@/api';
import { AppButton, BottomSheet, InlineBanner, Skeleton, Text, TextField } from '@/components';
import { PickerPermissionError } from '@/features/leave/certificates/pickers';
import { useTheme } from '@/theme';

import { LIMITS } from '../form';
import {
  chooseSitePhoto,
  discardPhoto,
  preparePhoto,
  takeSitePhoto,
  uploadSitePhoto,
  type PreparedPhoto,
} from '../photos';

const PREVIEW_HEIGHT = 200;

type Step =
  | { kind: 'choose' }
  | { kind: 'preparing' }
  | { kind: 'ready'; photo: PreparedPhoto }
  | { kind: 'uploading'; photo: PreparedPhoto; progress: number }
  | { kind: 'failed'; photo: PreparedPhoto; error: unknown };

export interface AddPhotoSheetProps {
  visible: boolean;
  reportId: string;
  onClose: () => void;
  onUploaded: () => Promise<void> | void;
}

/**
 * Camera or library, then a preview with an optional caption and the upload with its progress. The photo is
 * copied without its location and other metadata before anything is sent; the copy is deleted afterwards.
 */
export function AddPhotoSheet({ visible, reportId, onClose, onUploaded }: AddPhotoSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const describeError = useErrorMessage();
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [caption, setCaption] = useState('');
  const [permission, setPermission] = useState<'camera' | 'library' | null>(null);
  const [pickError, setPickError] = useState<unknown>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** The prepared copy on the phone, removed when the sheet closes or the screen goes. */
  const photoRef = useRef<PreparedPhoto | null>(null);

  const dropPhoto = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (photoRef.current) discardPhoto(photoRef.current.uri);
    photoRef.current = null;
  }, []);

  // The screen going away while the sheet is open drops the copy and stops the upload too.
  useEffect(() => dropPhoto, [dropPhoto]);

  // The editor mounts the sheet afresh for each "Add photo", so closing only has to clean up.
  const close = () => {
    dropPhoto();
    onClose();
  };

  const pick = async (from: 'camera' | 'library') => {
    setPermission(null);
    setPickError(null);
    try {
      const uri = from === 'camera' ? await takeSitePhoto() : await chooseSitePhoto();
      if (!uri) return;
      setStep({ kind: 'preparing' });
      const prepared = await preparePhoto(uri);
      photoRef.current = prepared;
      setStep({ kind: 'ready', photo: prepared });
    } catch (error) {
      setStep({ kind: 'choose' });
      if (error instanceof PickerPermissionError) setPermission(error.source);
      else setPickError(error);
    }
  };

  const upload = async (photo: PreparedPhoto) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStep({ kind: 'uploading', photo, progress: 0 });
    try {
      await uploadSitePhoto(reportId, photo, {
        caption,
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setStep({ kind: 'uploading', photo, progress });
        },
      });
      discardPhoto(photo.uri);
      photoRef.current = null;
      abortRef.current = null;
      setStep({ kind: 'choose' });
      await onUploaded();
    } catch (error) {
      if (controller.signal.aborted) return;
      abortRef.current = null;
      setStep({ kind: 'failed', photo, error });
    }
  };

  const photo =
    step.kind === 'ready' || step.kind === 'uploading' || step.kind === 'failed' ? step.photo : null;
  const uploading = step.kind === 'uploading';
  const percent = uploading ? Math.round(step.progress * 100) : 0;

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={t('photos.addTitle')}
      testID="site-report-add-photo"
      footer={
        photo ? (
          <AppButton
            label={step.kind === 'failed' ? t('photos.retry') : t('photos.upload')}
            loading={uploading}
            loadingLabel={t('photos.uploading', { percent })}
            onPress={() => upload(photo)}
            testID="site-report-photo-upload"
          />
        ) : null
      }
    >
      {step.kind === 'choose' ? (
        <View style={{ gap: theme.space[12] }}>
          {permission ? (
            <InlineBanner
              tone="warning"
              title={permission === 'camera' ? t('photos.permissionCamera') : t('photos.permissionLibrary')}
              action={{ label: t('photos.openSettings'), onPress: () => void Linking.openSettings() }}
              testID="site-report-photo-permission"
            />
          ) : null}
          {pickError ? (
            <InlineBanner
              tone="danger"
              title={describeError(pickError)}
              testID="site-report-photo-pick-error"
            />
          ) : null}
          <AppButton
            label={t('photos.take')}
            icon={Camera}
            variant="secondary"
            onPress={() => pick('camera')}
            testID="site-report-photo-camera"
          />
          <AppButton
            label={t('photos.choose')}
            icon={ImagePlus}
            variant="secondary"
            onPress={() => pick('library')}
            testID="site-report-photo-library"
          />
          <Text variant="labelCaption" color="textSecondary">
            {t('photos.privacy')}
          </Text>
        </View>
      ) : step.kind === 'preparing' ? (
        // The preview's place while the photo is scaled down, with what is happening under it.
        <View style={{ gap: theme.space[8] }} testID="site-report-photo-preparing">
          <Skeleton height={PREVIEW_HEIGHT} radius={theme.radius.control} />
          <Text variant="bodyDefault" color="textSecondary" align="center" accessibilityLiveRegion="polite">
            {t('photos.preparing')}
          </Text>
        </View>
      ) : photo ? (
        <ScrollView style={styles.scroll} contentContainerStyle={{ gap: theme.space[12] }}>
          <Image
            source={{ uri: photo.uri }}
            resizeMode="contain"
            style={[
              styles.preview,
              {
                height: PREVIEW_HEIGHT,
                borderRadius: theme.radius.control,
                backgroundColor: theme.colors.surfaceSunken,
              },
            ]}
            accessibilityIgnoresInvertColors
            testID="site-report-photo-preview"
          />
          <TextField
            label={t('photos.caption')}
            value={caption}
            onChangeText={setCaption}
            maxLength={LIMITS.caption}
            editable={!uploading}
            autoCapitalize="sentences"
            testID="site-report-photo-caption"
          />
          {uploading ? (
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: percent }}
              style={[styles.track, { backgroundColor: theme.colors.borderDefault }]}
              testID="site-report-photo-progress"
            >
              <View
                style={[styles.track, { width: `${percent}%`, backgroundColor: theme.colors.actionPrimary }]}
              />
            </View>
          ) : null}
          {step.kind === 'failed' ? (
            <InlineBanner
              tone="danger"
              title={t('photos.failed')}
              body={describeError(step.error)}
              testID="site-report-photo-failed"
            />
          ) : null}
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}

const TRACK_HEIGHT = 4;

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  preview: { width: '100%' },
  track: { height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, overflow: 'hidden' },
});
