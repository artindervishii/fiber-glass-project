import * as Location from 'expo-location';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet, haptics, Skeleton, SkeletonGroup, SkeletonRow, SkeletonText, Text } from '@/components';
import { useTheme } from '@/theme';

import type { AssignedJobSite } from '../api';

export interface JobSitePickerSheetProps {
  visible: boolean;
  sites: AssignedJobSite[];
  selectedId?: string;
  /** The list is still loading for the first time (nothing kept on the phone yet). */
  loading?: boolean;
  onSelect: (site: AssignedJobSite) => void;
  onClose: () => void;
}

function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * The phone's last known position, if location is already allowed: used only to sort the list and
 * show distances on screen. Never stored or sent, and no new fix is taken for it.
 */
function useLastKnownPosition(active: boolean) {
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted') return;
      const last = await Location.getLastKnownPositionAsync({ maxAge: 15 * 60_000 });
      if (!cancelled && last)
        setPosition({ latitude: last.coords.latitude, longitude: last.coords.longitude });
    })().catch((error: unknown) =>
      console.warn('Last known position unavailable', error instanceof Error ? error.name : 'unknown'),
    );
    return () => {
      cancelled = true;
    };
  }, [active]);
  return position;
}

/** "Where are you working today?" (design/screens/field/job-site-picker). */
export function JobSitePickerSheet({
  visible,
  sites,
  selectedId,
  loading = false,
  onSelect,
  onClose,
}: JobSitePickerSheetProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('attendance');
  const position = useLastKnownPosition(visible);
  const decimal = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });

  const rows = sites.map((site) => {
    const meters =
      position && site.latitude !== undefined && site.longitude !== undefined
        ? distanceMeters(position, { latitude: site.latitude, longitude: site.longitude })
        : null;
    return { site, meters };
  });
  if (position) rows.sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));

  const caption = (site: AssignedJobSite, meters: number | null) => {
    const parts: string[] = [];
    if (meters !== null) {
      parts.push(
        meters < 1000
          ? t('jobSites.metersAway', { value: Math.round(meters / 10) * 10 })
          : t('jobSites.kilometers', { value: decimal.format(meters / 1000) }),
      );
    }
    if (site.assignedToday) parts.push(t('jobSites.assignedToday'));
    else if (site.description) parts.push(site.description);
    else if (site.address) parts.push(site.address);
    return parts.join(' · ');
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('jobSites.title')}
      subtitle={position ? t('jobSites.subtitleNearest') : t('jobSites.subtitle')}
      testID="job-site-picker"
      footer={
        <Text variant="labelCaption" color="textTertiary" style={styles.center}>
          {t('jobSites.footer')}
        </Text>
      }
    >
      {rows.length === 0 && loading ? (
        <SkeletonGroup testID="job-site-picker-loading">
          {[0, 1, 2].map((key) => (
            <SkeletonRow
              key={key}
              minHeight={theme.size.button + theme.space[8]}
              leading={<Skeleton width={OUTER} height={OUTER} radius={theme.radius.full} />}
            >
              <SkeletonText variant="bodyStrong" width="55%" />
              <SkeletonText variant="labelCaption" width="35%" />
            </SkeletonRow>
          ))}
        </SkeletonGroup>
      ) : rows.length === 0 ? (
        <Text variant="bodyDefault" color="textSecondary">
          {t('jobSites.empty')}
        </Text>
      ) : (
        <View>
          {rows.map(({ site, meters }, index) => {
            const selected = site.id === selectedId;
            const subline = caption(site, meters);
            return (
              <Fragment key={site.id}>
                {index > 0 ? (
                  <View
                    style={[
                      styles.divider,
                      {
                        backgroundColor: theme.colors.borderDefault,
                        marginLeft: theme.space[32] + theme.space[4],
                      },
                    ]}
                  />
                ) : null}
                <Pressable
                  onPress={() => {
                    if (!selected) haptics.selection();
                    onSelect(site);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={[site.name, subline].filter(Boolean).join(', ')}
                  testID={`job-site-${site.id}`}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      gap: theme.space[12],
                      minHeight: theme.size.button + theme.space[8],
                      paddingVertical: theme.space[12],
                      backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.outer,
                      { borderColor: selected ? theme.colors.actionPrimary : theme.colors.borderStrong },
                    ]}
                  >
                    {selected ? (
                      <View style={[styles.inner, { backgroundColor: theme.colors.actionPrimary }]} />
                    ) : null}
                  </View>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{site.name}</Text>
                    {subline ? (
                      <Text variant="labelCaption" color="textSecondary">
                        {subline}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              </Fragment>
            );
          })}
        </View>
      )}
    </BottomSheet>
  );
}

const OUTER = 22;
const INNER = 10;
const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  divider: { height: 1 },
  outer: {
    width: OUTER,
    height: OUTER,
    borderRadius: OUTER / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: { width: INNER, height: INNER, borderRadius: INNER / 2 },
});
