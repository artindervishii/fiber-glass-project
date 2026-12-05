import { useRouter } from 'expo-router';
import { ChevronRight, CircleCheck, FileText, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useErrorMessage } from '@/api';
import {
  AppButton,
  Card,
  Icon,
  InlineBanner,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  Spinner,
  StatusChip,
  Text,
} from '@/components';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { formatFileSize } from '@/features/leave/certificates/fileRules';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage } from '@/i18n';
import { useTheme } from '@/theme';

import { openBriefingAttachment, useBriefing } from './api';
import { BriefingContent } from './components/BriefingContent';
import { ConfirmSection } from './components/ConfirmSection';
import { briefingChip, briefingDateLine, confirmedText, dialNumber } from './presentation';
import { clearViewedFiles } from './protectedFile';
import type { MyBriefingDetailResponse } from './types';

/** One safety briefing: the text, the contact person, the PDF, then the confirmation. */
export function BriefingDetailScreen({ id }: { id: string }) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('briefings');
  const query = useBriefing(id);
  const refresh = usePullToRefresh(() => query.refetch());
  // The downloaded PDF never outlives the screen.
  useEffect(() => () => clearViewedFiles(), []);
  return (
    <Screen
      header={<ScreenHeader title={t('detailTitle')} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="briefing-detail"
    >
      <QueryView
        query={query}
        testID="briefing-detail"
        loading={
          <View style={{ gap: theme.space[16] }}>
            <Skeleton height={60} />
            <Skeleton height={240} radius={theme.radius.card} />
          </View>
        }
      >
        {(briefing) => <BriefingDetail briefing={briefing} />}
      </QueryView>
    </Screen>
  );
}

function BriefingDetail({ briefing }: { briefing: MyBriefingDetailResponse }) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('briefings');
  const describeError = useErrorMessage();
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const timeZone = useMyProfile().data?.timeZone;
  const chip = briefingChip(briefing, language);
  const [opening, setOpening] = useState(false);
  const phone = briefing.contactPerson.phone ? dialNumber(briefing.contactPerson.phone) : null;

  const openAttachment = async () => {
    if (!briefing.attachment || opening) return;
    setOpening(true);
    try {
      await openBriefingAttachment(briefing.id, briefing.attachment.fileName);
    } catch (error) {
      showToast({ tone: 'error', message: describeError(error) });
    } finally {
      setOpening(false);
    }
  };

  const call = () => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch((error: unknown) =>
      console.warn('Opening the dialler failed', error instanceof Error ? error.name : 'unknown'),
    );
  };

  return (
    <>
      <View style={{ gap: theme.space[8] }}>
        <Text variant="headingH1" accessibilityRole="header" testID="briefing-title">
          {briefing.title}
        </Text>
        <View style={[styles.wrap, { gap: theme.space[8] }]}>
          <StatusChip label={chip.label} tone={chip.tone} icon={chip.icon} testID="briefing-status" />
          <Text variant="labelCaption" color="textSecondary" tabular>
            {briefingDateLine(briefing, { language, timeZone })}
          </Text>
        </View>
      </View>

      <BriefingContent content={briefing.content} />

      <Card tone="sunken" testID="briefing-contact">
        <View style={{ gap: theme.space[12] }}>
          <View style={{ gap: theme.space[2] }}>
            <Text variant="titleRow">{t('contact.title')}</Text>
            <Text variant="bodyDefault" color="textSecondary">
              {t('contact.body', { name: briefing.contactPerson.name })}
            </Text>
          </View>
          {phone ? (
            <AppButton
              label={t('contact.call', { name: briefing.contactPerson.name })}
              icon={Phone}
              variant="outline"
              onPress={call}
              testID="briefing-call"
            />
          ) : null}
        </View>
      </Card>

      {briefing.attachment ? (
        <Card
          onPress={() => void openAttachment()}
          accessibilityLabel={t('attachment.open', { name: briefing.attachment.fileName })}
          testID="briefing-attachment"
        >
          <View style={[styles.row, { gap: theme.space[12] }]}>
            <Icon icon={FileText} size={theme.size.iconMd} color={theme.colors.textSecondary} />
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={2}>
                {briefing.attachment.fileName}
              </Text>
              <Text variant="labelCaption" color="textSecondary">
                {t('attachment.meta', { size: formatFileSize(briefing.attachment.sizeBytes, language) })}
              </Text>
            </View>
            {opening ? (
              <Spinner size={theme.size.iconMd} color={theme.colors.textSecondary} />
            ) : (
              <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
            )}
          </View>
        </Card>
      ) : null}

      {briefing.status === 'PENDING' ? <ConfirmSection briefing={briefing} /> : null}
      {briefing.status === 'CONFIRMED' && briefing.confirmedAt ? (
        <InlineBanner
          tone="success"
          icon={CircleCheck}
          title={t('confirm.done')}
          body={confirmedText(briefing.confirmedAt, { language, timeZone })}
          testID="briefing-confirmed"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  flex: { flex: 1 },
});
