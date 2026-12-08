import { StatusBar } from 'expo-status-bar';
import { Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageURISource,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useErrorMessage } from '@/api';
import { AppButton, ConfirmDialog, Icon, LoadingImage, showToast, Text } from '@/components';
import { useMyProfile } from '@/features/profile/api';
import { formatDateTime } from '@/features/hours/datetime';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { deleteSiteReportPhoto } from '../api';
import type { SiteReportResponse } from '../types';

export interface PhotoViewerProps {
  report: SiteReportResponse;
  /** The photo to open, or null when closed. */
  index: number | null;
  onClose: () => void;
  editable: boolean;
  source: (photoId: string) => ImageURISource | null;
  onDeleted: () => Promise<void> | void;
}

/** Full-screen photos on the dark brand surface in both themes: swipe between them; in a draft, delete with a confirmation. */
export function PhotoViewer({ report, index, onClose, editable, source, onDeleted }: PhotoViewerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t, i18n } = useTranslation('siteReports');
  const describeError = useErrorMessage();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const timeZone = useMyProfile().data?.timeZone;
  // The grid mounts the viewer afresh for each photo it opens.
  const [current, setCurrent] = useState(index ?? 0);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const photos = report.photos;
  const photo = photos[current];

  if (index === null) return null;

  const remove = async () => {
    if (!photo) return;
    setDeleting(true);
    try {
      await deleteSiteReportPhoto(report.id, photo.id);
      setConfirming(false);
      await onDeleted();
    } catch (error) {
      showToast({ tone: 'error', message: describeError(error) });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      visible
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* Light status bar icons on the dark surface, in both themes. */}
      <StatusBar style="light" />
      <View
        style={[styles.root, { backgroundColor: theme.colors.surfaceBrand }]}
        testID="site-report-photo-viewer"
      >
        <View
          style={[
            styles.bar,
            {
              paddingTop: insets.top + theme.space[4],
              paddingHorizontal: theme.space[8],
              gap: theme.space[8],
            },
          ]}
        >
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('photos.close')}
            style={[styles.close, { width: theme.size.touchMinimum, height: theme.size.touchMinimum }]}
            testID="site-report-photo-close"
          >
            <Icon icon={X} size={theme.size.icon} color={theme.colors.textOnBrand} />
          </Pressable>
          <Text variant="titleRow" color="textOnBrand" tabular accessibilityLiveRegion="polite">
            {t('photos.position', { number: current + 1, total: photos.length })}
          </Text>
        </View>
        <FlatList
          data={photos}
          horizontal
          pagingEnabled
          initialScrollIndex={Math.min(index, Math.max(0, photos.length - 1))}
          getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          onMomentumScrollEnd={(event) =>
            setCurrent(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width)))
          }
          renderItem={({ item, index: position }) => {
            const uri = source(item.id);
            return (
              <View style={[styles.page, { width }]}>
                {uri ? (
                  <LoadingImage
                    source={uri}
                    resizeMode="contain"
                    style={styles.image}
                    // Until the photo is in, a 4:3 block in the middle of the page (most site photos are
                    // landscape), in the brand surface's own tone.
                    placeholderStyle={{
                      position: 'absolute',
                      left: 0,
                      top: '50%',
                      width,
                      height: width * PLACEHOLDER_RATIO,
                      marginTop: (-width * PLACEHOLDER_RATIO) / 2,
                      backgroundColor: theme.colors.overlayOnBrandChip,
                    }}
                    accessibilityLabel={
                      item.caption ?? t('photos.position', { number: position + 1, total: photos.length })
                    }
                    accessibilityIgnoresInvertColors
                  />
                ) : null}
              </View>
            );
          }}
        />
        {/* Caption and actions sit on the normal raised surface, so their colours read in both themes. */}
        <View
          style={{
            backgroundColor: theme.colors.surfaceRaised,
            borderTopLeftRadius: theme.radius.sheet,
            borderTopRightRadius: theme.radius.sheet,
            paddingHorizontal: theme.size.screenMargin,
            paddingTop: theme.space[16],
            paddingBottom: Math.max(insets.bottom, theme.space[16]) + theme.space[4],
            gap: theme.space[12],
          }}
        >
          {photo?.caption ? <Text variant="bodyDefault">{photo.caption}</Text> : null}
          {photo ? (
            <Text variant="labelCaption" color="textSecondary">
              {`${photo.uploadedBy.displayName} · ${formatDateTime(photo.uploadedAt, { timeZone, language })}`}
            </Text>
          ) : null}
          {editable && photo ? (
            <AppButton
              label={t('photos.delete')}
              icon={Trash2}
              variant="destructive-outline"
              onPress={() => setConfirming(true)}
              testID="site-report-photo-delete"
            />
          ) : null}
        </View>
      </View>
      <ConfirmDialog
        visible={confirming}
        title={t('photos.deleteTitle')}
        body={t('photos.deleteBody')}
        confirmLabel={t('photos.delete')}
        cancelLabel={t('photos.keep')}
        icon={Trash2}
        tone="danger"
        confirming={deleting}
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
        testID="site-report-photo-delete-dialog"
      />
    </Modal>
  );
}

/** Height ÷ width of the placeholder shown while a photo loads. */
const PLACEHOLDER_RATIO = 3 / 4;

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center' },
  close: { alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1, justifyContent: 'center' },
  image: { flex: 1, width: '100%' },
});
