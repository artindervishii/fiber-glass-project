import { Camera, ImageOff } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton, haptics, Icon, LoadingImage, Text } from '@/components';
import { useOfflineStore } from '@/offline/store';
import { useTheme } from '@/theme';

import { LIMITS, type FormErrors } from '../form';
import type { SiteReportPhotoResponse, SiteReportResponse } from '../types';
import { AddPhotoSheet } from './AddPhotoSheet';
import { FieldMessage, Section, useFieldError } from './EditorSections';
import { PhotoViewer } from './PhotoViewer';
import { usePhotoSources } from './photoSource';

const COLUMNS = 3;
const PRESSED_OPACITY = 0.8;

export interface PhotosSectionProps {
  report: SiteReportResponse;
  /** Draft: photos can be added and deleted. */
  editable: boolean;
  errors?: FormErrors;
  /** After a photo was added or deleted (the report is loaded again). */
  onChanged?: () => Promise<void> | void;
}

/** Photo thumbnails (tap for full screen) and, in a draft, "Add photo" up to 12. */
export function PhotosSection({ report, editable, errors = {}, onChanged }: PhotosSectionProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const fieldError = useFieldError();
  const online = useOfflineStore((s) => s.online);
  const { source, retry, attempt } = usePhotoSources(report.id);
  const [width, setWidth] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  // A fresh add-photo sheet each time (no caption or photo left from the last one).
  const [addKey, setAddKey] = useState(0);
  const photos = report.photos;
  const full = photos.length >= LIMITS.photos;
  const gap = theme.space[8];
  const tile = width > 0 ? Math.floor((width - gap * (COLUMNS - 1)) / COLUMNS) : 0;
  const errorText =
    errors.photos === 'TOO_MANY' ? t('photos.limit', { max: LIMITS.photos }) : fieldError(errors.photos);

  if (!editable && photos.length === 0) return null;

  return (
    <Section
      title={t('photos.title')}
      caption={editable ? t('photos.privacy') : undefined}
      testID="site-report-photos"
    >
      {photos.length > 0 ? (
        <View
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={[styles.grid, { gap }]}
          testID="site-report-photo-grid"
        >
          {tile > 0
            ? photos.map((photo, index) => (
                <Thumbnail
                  key={photo.id}
                  photo={photo}
                  index={index}
                  total={photos.length}
                  size={tile}
                  source={source(photo.id)}
                  canRetry={attempt === 0}
                  onRetry={retry}
                  onPress={() => setViewing(index)}
                />
              ))
            : null}
        </View>
      ) : null}
      {/* The limit only matters while photos can still be added. */}
      {editable ? (
        <Text variant="labelCaption" color="textSecondary" tabular testID="site-report-photo-count">
          {t('photos.count', { count: photos.length, max: LIMITS.photos })}
        </Text>
      ) : null}
      <FieldMessage message={errorText} testID="site-report-photos-error" />
      {editable ? (
        full ? (
          <Text variant="labelCaption" color="textSecondary">
            {t('photos.limit', { max: LIMITS.photos })}
          </Text>
        ) : (
          <AppButton
            label={t('photos.addTitle')}
            icon={Camera}
            variant="outline"
            fullWidth={false}
            disabled={!online}
            onPress={() => {
              setAddKey((key) => key + 1);
              setAdding(true);
            }}
            testID="site-report-photo-add"
          />
        )
      ) : null}
      <PhotoViewer
        key={viewing ?? 'closed'}
        report={report}
        index={viewing}
        onClose={() => setViewing(null)}
        editable={editable}
        source={source}
        onDeleted={async () => {
          setViewing(null);
          await onChanged?.();
        }}
      />
      {editable ? (
        <AddPhotoSheet
          key={addKey}
          visible={adding}
          reportId={report.id}
          onClose={() => setAdding(false)}
          onUploaded={async () => {
            setAdding(false);
            await onChanged?.();
          }}
        />
      ) : null}
    </Section>
  );
}

interface ThumbnailProps {
  photo: SiteReportPhotoResponse;
  index: number;
  total: number;
  size: number;
  source: ReturnType<ReturnType<typeof usePhotoSources>['source']>;
  canRetry: boolean;
  onRetry: () => void;
  onPress: () => void;
}

function Thumbnail({ photo, index, total, size, source, canRetry, onRetry, onPress }: ThumbnailProps) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const [failed, setFailed] = useState(false);
  const label = [t('photos.open', { number: index + 1 }), photo.caption].filter(Boolean).join(', ');
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="imagebutton"
      accessibilityLabel={label}
      accessibilityHint={t('photos.position', { number: index + 1, total })}
      testID={`site-report-photo-${index}`}
      style={({ pressed }) => [
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.borderDefault,
          backgroundColor: theme.colors.surfaceSunken,
          opacity: pressed ? PRESSED_OPACITY : 1,
        },
      ]}
    >
      {source && !failed ? (
        <LoadingImage
          source={source}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
          testID={`site-report-photo-${index}-image`}
          onError={() => {
            if (canRetry) onRetry();
            else setFailed(true);
          }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={styles.center} accessibilityLabel={t('photos.loadFailed')}>
          <Icon icon={ImageOff} size={theme.size.iconMd} color={theme.colors.textTertiary} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { overflow: 'hidden', borderWidth: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
