import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { CircleCheck, CloudOff, History, Info, Send, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ScrollView } from 'react-native';

import { isApiError, useErrorMessage } from '@/api';
import {
  AppButton,
  ConfirmDialog,
  InlineBanner,
  Screen,
  ScreenHeader,
  showToast,
  Skeleton,
  StatusChip,
  Text,
} from '@/components';
import { useCurrentUser } from '@/features/auth';
import { formatShortDateYear, zonedIsoDate } from '@/features/hours/datetime';
import { QueryView } from '@/features/hours/components/QueryView';
import { usePullToRefresh } from '@/features/hours/components/usePullToRefresh';
import { useMyProfile } from '@/features/profile/api';
import { isLanguage, type Language } from '@/i18n';
import { formatTime } from '@/i18n/format';
import { useOfflineStore } from '@/offline/store';
import { useTheme } from '@/theme';

import { fetchSiteReport, siteReportKeys, useActivitySuggestions, useSiteReport } from './api';
import { CrewSection, Section, TextSection, WeatherSection } from './components/EditorSections';
import { PhotosSection } from './components/PhotosSection';
import { QuantitiesSection } from './components/QuantitiesSection';
import { activityAnchor, firstMarkedField, formatDecimal } from './form';
import { reportChip, reportDateText } from './presentation';
import type { SiteReportResponse } from './types';
import { useFieldAnchors } from './useFieldAnchors';
import { useSiteReportEditor, type SaveState } from './useSiteReportEditor';

/** The conflict toast stays longer than a plain one: it carries the "Keep my version" action. */
const CONFLICT_TOAST_MS = 6000;

/** One daily site report: the editor while it is a draft, read-only once submitted. */
export function SiteReportEditorScreen({ id }: { id: string }) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('siteReports');
  const query = useSiteReport(id);
  const refresh = usePullToRefresh(() => query.refetch());
  const report = query.data;

  if (report?.status === 'DRAFT') return <DraftEditor key={report.id} report={report} />;

  return (
    <Screen
      header={<ScreenHeader title={t('editorTitle')} onBack={() => router.back()} />}
      refreshControl={refresh}
      testID="site-report-screen"
    >
      <QueryView
        query={query}
        testID="site-report"
        loading={
          <View style={{ gap: theme.space[16] }}>
            <Skeleton height={60} />
            <Skeleton height={160} radius={theme.radius.card} />
            <Skeleton height={120} radius={theme.radius.card} />
          </View>
        }
      >
        {(loaded) => <SubmittedReport report={loaded} />}
      </QueryView>
    </Screen>
  );
}

function useLanguage(): Language | undefined {
  const { i18n } = useTranslation();
  return isLanguage(i18n.language) ? i18n.language : undefined;
}

/** Job site, day and status at the top of both views. */
function ReportHeader({
  report,
  timeZone,
  children,
}: {
  report: SiteReportResponse;
  timeZone?: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const language = useLanguage();
  const chip = reportChip(report.status, language);
  const today = zonedIsoDate(new Date(), timeZone);
  return (
    <View style={{ gap: theme.space[8] }}>
      <View style={{ gap: theme.space[2] }}>
        <Text variant="headingH1" accessibilityRole="header" testID="site-report-site">
          {report.jobSite.name}
        </Text>
        {report.project ? (
          <Text variant="bodyDefault" color="textSecondary">
            {report.project.name}
          </Text>
        ) : null}
      </View>
      <View style={[styles.wrap, { gap: theme.space[8] }]}>
        <StatusChip label={chip.label} tone={chip.tone} icon={chip.icon} testID="site-report-status" />
        <Text variant="bodyStrong" testID="site-report-date">
          {reportDateText(report.date, today, language)}
        </Text>
      </View>
      {children}
    </View>
  );
}

function saveStateText(state: SaveState, t: TFunction<'siteReports'>, timeZone?: string) {
  switch (state.kind) {
    case 'saving':
      return t('save.saving');
    case 'saved':
      return t('save.savedAt', { time: formatTime(state.atMs, timeZone) });
    case 'local':
      return t('save.local');
    default:
      return null;
  }
}

function DraftEditor({ report }: { report: SiteReportResponse }) {
  const router = useRouter();
  const theme = useTheme();
  const client = useQueryClient();
  const userId = useCurrentUser()?.id;
  const { t } = useTranslation('siteReports');
  const describeError = useErrorMessage();
  const language = useLanguage();
  const timeZone = useMyProfile().data?.timeZone;
  const online = useOfflineStore((s) => s.online);
  const editor = useSiteReportEditor(report, language);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { anchor, scrollTo } = useFieldAnchors(scrollRef, theme.space[16]);
  // Set when a submit is checked; once its marks are on screen, the topmost one is scrolled into view.
  const scrollToMark = useRef(false);
  const suggestions = useActivitySuggestions(report.jobSite.id).data ?? [];
  const [confirming, setConfirming] = useState(false);
  const [submitTried, setSubmitTried] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const { form, errors, update } = editor;
  const hasErrors = Object.keys(errors).length > 0;
  const saveLine = saveStateText(editor.saveState, t, timeZone);

  useEffect(() => {
    const marked = firstMarkedField(errors, form);
    if (!scrollToMark.current || !marked) return;
    scrollToMark.current = false;
    scrollTo(marked);
  }, [errors, form, scrollTo]);

  const reloadAfterPhotos = async () => {
    try {
      const fresh = await client.fetchQuery({
        queryKey: siteReportKeys.detail(userId, report.id),
        queryFn: () => fetchSiteReport(report.id),
        staleTime: 0,
      });
      editor.adoptServerVersion(fresh);
      void client.invalidateQueries({ queryKey: siteReportKeys.list(userId) });
    } catch (error) {
      showToast({ tone: 'error', message: describeError(error) });
    }
  };

  const saveDraft = async () => {
    editor.validate('draft');
    const ok = await editor.saveNow();
    const error = editor.lastError();
    if (ok) showToast({ tone: 'success', message: t('save.saved') });
    else if (!isConflict(error)) showToast({ tone: 'error', message: describeError(error) });
  };

  const askSubmit = () => {
    setSubmitTried(true);
    scrollToMark.current = true;
    if (editor.validate('submit')) {
      scrollToMark.current = false;
      setConfirming(true);
    }
  };

  const submit = async () => {
    // The server's field errors arrive with the result; the effect scrolls once they are marked.
    scrollToMark.current = true;
    const result = await editor.submit();
    if (result !== 'invalid') scrollToMark.current = false;
    setConfirming(false);
    if (result === 'submitted') showToast({ tone: 'success', message: t('submit.done') });
    else if (result === 'failed' && !isConflict(editor.lastError())) {
      showToast({ tone: 'error', message: describeError(editor.lastError()) });
    }
  };

  const keepMine = async () => {
    setKeeping(true);
    try {
      if (!(await editor.keepMine()))
        showToast({ tone: 'error', message: describeError(editor.lastError()) });
    } finally {
      setKeeping(false);
    }
  };

  // Autosave can hit a conflict while the user types far below the footer banner: say so once, where they are.
  const conflict = editor.saveState.kind === 'conflict';
  const conflictShown = useRef(false);
  useEffect(() => {
    if (conflict && !conflictShown.current) {
      showToast({
        tone: 'error',
        message: t('conflict.title'),
        action: { label: t('conflict.action'), onPress: () => void keepMine() },
        durationMs: CONFLICT_TOAST_MS,
      });
    }
    conflictShown.current = conflict;
  });

  return (
    <Screen
      header={<ScreenHeader title={t('editorTitle')} onBack={() => router.back()} />}
      scrollRef={scrollRef}
      footer={
        <>
          {/* In the footer, so it is in view wherever the user is typing and explains the disabled Submit. */}
          {editor.saveState.kind === 'conflict' ? (
            <InlineBanner
              tone="warning"
              icon={TriangleAlert}
              title={t('conflict.title')}
              action={keeping ? undefined : { label: t('conflict.action'), onPress: () => void keepMine() }}
              testID="site-report-conflict"
            />
          ) : submitTried && hasErrors ? (
            <InlineBanner
              tone="danger"
              icon={TriangleAlert}
              title={t('submit.invalid')}
              testID="site-report-invalid"
            />
          ) : null}
          <AppButton
            label={t('save.draft')}
            variant="secondary"
            onPress={saveDraft}
            loading={editor.saveState.kind === 'saving' && !editor.submitting}
            disabled={!online || editor.submitting || editor.saveState.kind === 'conflict'}
            testID="site-report-save"
          />
          <AppButton
            label={t('submit.action')}
            icon={Send}
            onPress={askSubmit}
            loading={editor.submitting}
            disabled={!online || editor.saveState.kind === 'conflict'}
            testID="site-report-submit"
          />
        </>
      }
      testID="site-report-editor"
    >
      <ReportHeader report={report} timeZone={timeZone}>
        {saveLine ? (
          <Text
            variant="labelCaption"
            color="textSecondary"
            tabular
            accessibilityLiveRegion="polite"
            testID="site-report-save-state"
          >
            {saveLine}
          </Text>
        ) : null}
      </ReportHeader>

      {!online ? (
        <InlineBanner
          tone="offline"
          icon={CloudOff}
          title={t('offline.title')}
          body={t('offline.body')}
          testID="site-report-offline"
        />
      ) : null}
      {editor.restored ? (
        <InlineBanner tone="info" icon={History} title={t('save.restored')} testID="site-report-restored" />
      ) : null}
      {editor.discardedLocal ? (
        <InlineBanner tone="info" icon={Info} title={t('save.discarded')} testID="site-report-discarded" />
      ) : null}
      {report.reopenedAt && report.reopenedBy ? (
        <InlineBanner
          tone="info"
          title={t('submitted.reopened', {
            name: report.reopenedBy.displayName,
            date: formatShortDateYear(zonedIsoDate(report.reopenedAt, timeZone), language),
          })}
          testID="site-report-reopened"
        />
      ) : null}

      {/* Each field's place, so a failed submit can bring the topmost marked one into view. */}
      <View ref={anchor('weather')} collapsable={false}>
        <WeatherSection form={form} errors={errors} update={update} />
      </View>
      <CrewSection crew={report.crew} totalMinutes={report.crewWorkedMinutes} timeZone={timeZone} />
      <View ref={anchor('workPerformed')} collapsable={false}>
        <TextSection field="workPerformed" form={form} errors={errors} update={update} />
      </View>
      <View ref={anchor('quantities')} collapsable={false}>
        <QuantitiesSection
          form={form}
          errors={errors}
          update={update}
          suggestions={suggestions}
          language={language}
          anchor={anchor}
          onSuggestionsOpen={(rowKey) => scrollTo(activityAnchor(rowKey))}
        />
      </View>
      {/* A single field's label is its heading; the groups above and below have section titles. */}
      {(['obstructions', 'incidents', 'notes'] as const).map((field) => (
        <View key={field} ref={anchor(field)} collapsable={false}>
          <TextSection field={field} form={form} errors={errors} update={update} />
        </View>
      ))}
      <View ref={anchor('photos')} collapsable={false}>
        <PhotosSection report={report} editable errors={errors} onChanged={reloadAfterPhotos} />
      </View>

      <ConfirmDialog
        visible={confirming}
        title={t('submit.confirmTitle')}
        body={t('submit.confirmBody')}
        confirmLabel={t('submit.confirm')}
        cancelLabel={t('submit.cancel')}
        tone="primary"
        icon={Send}
        confirming={editor.submitting}
        onConfirm={submit}
        onCancel={() => setConfirming(false)}
        testID="site-report-submit-dialog"
      />
    </Screen>
  );
}

function isConflict(error: unknown): boolean {
  return isApiError(error) && error.code === 'CONFLICT';
}

/** A submitted report: everything read-only, with who submitted it and when. */
function SubmittedReport({ report }: { report: SiteReportResponse }) {
  const theme = useTheme();
  const { t } = useTranslation('siteReports');
  const language = useLanguage();
  const timeZone = useMyProfile().data?.timeZone;
  const submittedBy = report.submittedBy ?? report.author;
  const none = t('readOnly.none');
  const weather = report.weather
    ? [
        t(`weather.condition.${report.weather.condition}`),
        ...(report.weather.temperatureC !== undefined
          ? [`${report.weather.temperatureC} ${t('weather.unit')}`]
          : []),
      ].join(' · ')
    : none;

  return (
    <>
      <ReportHeader report={report} timeZone={timeZone}>
        {report.submittedAt ? (
          <InlineBanner
            tone="success"
            icon={CircleCheck}
            title={t('submitted.at', {
              date: formatShortDateYear(zonedIsoDate(report.submittedAt, timeZone), language),
              time: formatTime(report.submittedAt, timeZone),
              name: submittedBy.displayName,
            })}
            testID="site-report-submitted"
          />
        ) : null}
      </ReportHeader>
      <ReadOnlyBlock title={t('weather.title')} value={weather} testID="site-report-weather" />
      <CrewSection crew={report.crew} totalMinutes={report.crewWorkedMinutes} timeZone={timeZone} />
      <ReadOnlyBlock
        title={t('work.title')}
        value={report.workPerformed ?? none}
        testID="site-report-workPerformed"
      />
      <Section title={t('quantities.title')} testID="site-report-quantities">
        {report.quantities.length === 0 ? (
          <Text variant="bodyDefault" color="textSecondary">
            {none}
          </Text>
        ) : (
          <View style={{ gap: theme.space[8] }}>
            {report.quantities.map((quantity, index) => (
              <View key={`${quantity.activity}-${index}`} style={[styles.quantity, { gap: theme.space[12] }]}>
                <Text variant="bodyDefault" style={styles.flex}>
                  {quantity.activity}
                </Text>
                <Text variant="numeralBody" tabular>
                  {`${formatDecimal(quantity.quantity, language)} ${t(`units.${quantity.unit}`)}`}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Section>
      <ReadOnlyBlock
        title={t('obstructions.title')}
        value={report.obstructions ?? none}
        testID="site-report-obstructions"
      />
      <ReadOnlyBlock
        title={t('incidents.title')}
        value={report.incidents ?? none}
        testID="site-report-incidents"
      />
      <ReadOnlyBlock title={t('notes.title')} value={report.notes ?? none} testID="site-report-notes" />
      <PhotosSection report={report} editable={false} />
    </>
  );
}

function ReadOnlyBlock({ title, value, testID }: { title: string; value: string; testID?: string }) {
  return (
    <Section title={title} testID={testID}>
      <Text variant="bodyLarge" selectable>
        {value}
      </Text>
    </Section>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  quantity: { flexDirection: 'row', alignItems: 'baseline' },
  flex: { flex: 1 },
});
