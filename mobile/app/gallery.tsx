/**
 * Dev-only component gallery for visual checks against design/components (open fiberglassaa://gallery).
 * Sample texts are fixtures for this screen only. Deleted before release.
 */
import { router } from 'expo-router';
import {
  Bell,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  Coffee,
  Globe,
  MapPin,
  Moon,
  Pencil,
  Play,
  Plus,
  Smartphone,
  Square,
  TriangleAlert,
  User,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import {
  AppButton,
  BottomSheet,
  CertificateUpload,
  ChoiceChip,
  ConfirmDialog,
  DateRangeSheet,
  EmptyState,
  HeroCard,
  HomeHeader,
  InlineBanner,
  JobSiteRow,
  LeaveRequestRow,
  ListGroup,
  NotificationRow,
  RadioRow,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SettingsRow,
  showToast,
  Skeleton,
  StatusChip,
  StrandProgress,
  Text,
  TextField,
  TimesheetRow,
  WeekStrand,
} from '@/components';
import { useTheme, useThemePreferenceStore, type ThemePreference } from '@/theme';

/** Stands in for a picked photo in the attached-certificate preview. */
const SAMPLE_PREVIEW = require('../assets/icon.png') as number;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space[12] }}>
      <Text variant="labelGroup" color="textTertiary">
        {title}
      </Text>
      {children}
    </View>
  );
}

const WEEK = [
  { key: 'mo', label: 'Mo', kind: 'recorded', value: '8:27' },
  { key: 'tu', label: 'Tu', kind: 'recorded', value: '8:52' },
  { key: 'we', label: 'We', kind: 'leave', value: 'Leave' },
  { key: 'th', label: 'Th', kind: 'attention', value: 'Open' },
  { key: 'fr', label: 'Fr', kind: 'today', value: '4:02' },
  { key: 'sa', label: 'Sa', kind: 'off' },
  { key: 'su', label: 'Su', kind: 'off' },
] as const;

export default function Gallery() {
  const theme = useTheme();
  const preference = useThemePreferenceStore((s) => s.preference);
  const setPreference = useThemePreferenceStore((s) => s.setPreference);
  const [chip, setChip] = useState('annual');
  const [toggle, setToggle] = useState(true);
  const [segment, setSegment] = useState<'week' | 'month'>('week');
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [dates, setDates] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!__DEV__) router.replace('/');
  }, []);
  if (!__DEV__) return null;

  return (
    <Screen
      header={<ScreenHeader title="Component gallery" onBack={() => router.back()} />}
      gap={theme.space[32]}
    >
      <SegmentedControl<ThemePreference>
        options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={preference}
        onChange={setPreference}
      />

      <Section title="Buttons">
        <AppButton label="Start Work" variant="success-hero" icon={Play} iconFilled />
        <AppButton label="Start Break" variant="break-hero" icon={Coffee} />
        <AppButton label="Stop Work" variant="destructive" icon={Square} iconFilled />
        <AppButton label="Stop Work" variant="destructive-tonal" icon={Square} iconFilled />
        <AppButton label="Cancel Request" variant="destructive-outline" />
        <AppButton
          label="Sign in"
          loadingLabel="Signing in…"
          loading={loading}
          onPress={() => {
            setLoading(true);
            setTimeout(() => setLoading(false), 1500);
          }}
        />
        <AppButton label="Request Correction" variant="secondary" icon={Pencil} />
        <AppButton label="Submit Request" disabled />
        <AppButton label="Forgot password?" variant="text" />
        <AppButton label="Upload file" variant="secondary" size="compact" />
      </Section>

      <Section title="Inputs">
        <TextField label="Employee ID or email" placeholder="e.g. FG-2041" leftIcon={User} />
        <TextField label="Password" secure value="secret-value" leftIcon={Globe} />
        <TextField
          label="Employee ID or email"
          value="arben.krasniqi@"
          error="Enter a valid email or employee ID."
        />
        <TextField label="Recorded start" value="07:05" readOnly />
        <TextField label="Employee ID" value="FG-2041" disabled />
        <TextField
          label="Reason for correction"
          multiline
          maxLength={300}
          showCounter
          value="Forgot to stop work."
        />
      </Section>

      <Section title="Chips">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[8] }}>
          <StatusChip tone="neutral" icon={Clock} label="Not working" />
          <StatusChip tone="success" icon={Play} iconFilled label="Working" />
          <StatusChip tone="warning" icon={Coffee} label="On break" />
          <StatusChip tone="danger" icon={TriangleAlert} label="Missing clock-out" />
          <StatusChip tone="accent" icon={Smartphone} label="Saved on device" />
          <StatusChip tone="success" icon={CircleCheck} label="Approved" />
        </View>
        <View style={{ flexDirection: 'row', gap: theme.space[8] }}>
          <ChoiceChip label="Annual leave" selected={chip === 'annual'} onPress={() => setChip('annual')} />
          <ChoiceChip
            label="Unbezahlter Urlaub"
            selected={chip === 'unpaid'}
            onPress={() => setChip('unpaid')}
          />
        </View>
        <SegmentedControl
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
          value={segment}
          onChange={setSegment}
        />
      </Section>

      <Section title="Navigation">
        <HomeHeader
          date="Friday, 27 November"
          greeting="Good morning, Arben"
          unreadCount={3}
          onBellPress={() => undefined}
        />
        <ScreenHeader title="Request correction" onBack={() => undefined} />
      </Section>

      <Section title="Hero">
        <HeroCard
          state="idle"
          chips={<StatusChip tone="brand" icon={Clock} label="Not working" />}
          label="Worked today"
          value="0:00"
          unit="hours"
          footer={{
            icon: MapPin,
            title: 'FTTH Leipzig-Gohlis · Lot 3',
            caption: 'Georg-Schumann-Straße 118',
            actionLabel: 'Change',
            onPress: () => undefined,
          }}
        />
        <HeroCard
          state="working"
          chips={<StatusChip tone="brand" icon={Play} iconFilled iconColor="statusLiveDot" label="Working" />}
          label="Working time"
          value="04:02:18"
          subline="Started 07:12 · Break 0:30 h"
          footer={{
            icon: MapPin,
            title: 'FTTH Leipzig-Gohlis · Lot 3',
            caption: 'Location saved at start · 07:12',
          }}
        />
        <HeroCard
          state="break"
          chips={<StatusChip tone="onWarning" icon={Coffee} label="On break" />}
          label="Break time"
          value="00:12:45"
          subline="Break started 11:44 · Worked today 4:02 h"
          footer={{
            icon: Clock,
            title: 'Working time is paused',
            caption: 'Breaks under 1 minute are not recorded.',
          }}
        />
        <HeroCard
          state="completed"
          label="Total worked · Friday, 27 November"
          value="8:27"
          unit="hours"
          stats={[
            { label: 'Start', value: '07:12' },
            { label: 'End', value: '16:24' },
            { label: 'Break', value: '0:45 h' },
          ]}
          footer={{
            icon: MapPin,
            title: 'FTTH Leipzig-Gohlis · Lot 3',
            caption: 'End location saved · synced 16:24',
          }}
        />
      </Section>

      <Section title="Strand">
        <WeekStrand title="This week" total="29:21" target="of 40:00 h" days={[...WEEK]} />
        <StrandProgress value={25.3} target={40} />
      </Section>

      <Section title="Rows">
        <JobSiteRow
          name="FTTH Leipzig-Gohlis · Lot 3"
          address="Georg-Schumann-Straße 118"
          canChange
          onChange={() => undefined}
        />
        <TimesheetRow
          weekday="Tue"
          day="24"
          range="06:58 – 16:35"
          breakLabel="Break 0:45"
          total="8:52"
          unit="hours"
          onPress={() => undefined}
        />
        <ListGroup>
          <TimesheetRow
            weekday="Mon"
            day="23"
            range="07:02 – 16:14"
            breakLabel="Break 0:45"
            total="8:27"
            onPress={() => undefined}
          />
          <TimesheetRow
            weekday="Wed"
            day="25"
            total="8:00"
            status={{ tone: 'accent', icon: CalendarDays, label: 'Annual leave' }}
            onPress={() => undefined}
          />
          <TimesheetRow
            weekday="Thu"
            day="26"
            range="07:05 – ––:––"
            total="–:––"
            totalTone="danger"
            status={{ tone: 'danger', icon: TriangleAlert, label: 'Missing clock-out' }}
            onPress={() => undefined}
          />
          <TimesheetRow
            weekday="Fri"
            day="27"
            range="07:12 – now"
            breakLabel="Today · working"
            total="4:02"
            today
            onPress={() => undefined}
          />
          <TimesheetRow weekday="Sat" offDayCaption="28 Nov · Weekend" />
          <TimesheetRow weekday="Sun" offDayCaption="29 Nov · Weekend" />
        </ListGroup>
        <LeaveRequestRow
          type="Annual leave"
          dates="Fri, 4 Dec 2026 · 1 working day"
          status={{ tone: 'warning', icon: Clock, label: 'Pending' }}
        />
        <ListGroup>
          <LeaveRequestRow
            type="Annual leave"
            dates="23 – 31 Dec · 6 days"
            status={{ tone: 'success', icon: CircleCheck, label: 'Approved' }}
            onPress={() => undefined}
          />
          <LeaveRequestRow
            type="Annual leave"
            dates="Fri, 4 Dec · 1 day"
            status={{ tone: 'warning', icon: Clock, label: 'Pending' }}
            onPress={() => undefined}
          />
        </ListGroup>
        <NotificationRow
          icon={CircleCheck}
          iconColor="statusSuccessText"
          title="Leave request approved"
          body="23 – 31 Dec · 6 working days"
          time="09:14"
          unread
        />
        <ListGroup title="Settings">
          <SettingsRow icon={Globe} label="Language" value="English" onPress={() => undefined} />
          <SettingsRow icon={Moon} label="Appearance" value="System" onPress={() => undefined} />
          <SettingsRow
            icon={Bell}
            label="Sign in with Face ID"
            caption="On"
            control="toggle"
            toggleValue={toggle}
            onToggle={setToggle}
          />
          <RadioRow label="English" selected onPress={() => undefined} />
        </ListGroup>
        <SettingsRow icon={Globe} label="Language" value="English" onPress={() => undefined} />
      </Section>

      <Section title="Feedback">
        <InlineBanner
          tone="offline"
          title="You’re offline"
          body="Time tracking still works. Entries are saved on your device."
        />
        <InlineBanner
          tone="brand"
          title="You’re offline"
          body="Time tracking still works. Entries are saved on your device."
        />
        <InlineBanner
          tone="warning"
          title="2 entries waiting to sync"
          body="We’ll sync automatically when you’re back online."
        />
        <InlineBanner
          tone="danger"
          title="Sync failed"
          body="Your entries are still safe on this device."
          action={{ label: 'Retry', onPress: () => undefined }}
        />
        <InlineBanner tone="success" title="All entries synced" body="Last sync today at 16:21." />
        <InlineBanner
          tone="info"
          title="Location is captured twice a day"
          body="Once when you start and once when you stop."
        />
        <AppButton
          label="Toast"
          variant="secondary"
          onPress={() => showToast({ message: 'Break started at 11:44', tone: 'success' })}
        />
        <AppButton
          label="Toast with action (bottom)"
          variant="secondary"
          onPress={() =>
            showToast({
              message: 'Couldn’t submit the request',
              tone: 'error',
              position: 'bottom',
              action: { label: 'Retry', onPress: () => undefined },
            })
          }
        />
        <AppButton label="Bottom sheet" variant="secondary" onPress={() => setSheet(true)} />
        <AppButton label="Dialog" variant="secondary" onPress={() => setDialog(true)} />
        <AppButton
          label="Date range"
          variant="secondary"
          icon={CalendarDays}
          onPress={() => setDates(true)}
        />
      </Section>

      <Section title="Upload">
        <CertificateUpload
          state="empty"
          title="Add doctor’s certificate"
          onTakePhoto={() => undefined}
          onChooseFile={() => undefined}
        />
        <CertificateUpload
          state="uploading"
          file={{ name: 'certificate_2026-11-30.jpg', sizeLabel: '1.8 MB' }}
          uploadedLabel="1.2 MB"
          progress={0.64}
          onCancel={() => undefined}
        />
        <CertificateUpload
          state="attached"
          file={{ name: 'certificate_30-11.jpg', sizeLabel: 'Photo · 1.8 MB' }}
          onRemove={() => undefined}
        />
        <CertificateUpload
          state="attached"
          file={{ name: 'certificate_30-11.jpg', sizeLabel: 'Photo · 1.8 MB' }}
          previewUri={Image.resolveAssetSource(SAMPLE_PREVIEW)?.uri}
          onPreview={() => undefined}
          onRemove={() => undefined}
        />
        <CertificateUpload
          state="failed"
          file={{ name: 'certificate_30-11.jpg', sizeLabel: '1.8 MB' }}
          failedHint="The connection dropped at 64 %. The photo is still on this device."
          onRetry={() => undefined}
          onRemove={() => undefined}
        />
      </Section>

      <Section title="States">
        <EmptyState
          variant="card"
          icon={CalendarDays}
          title="No leave requests yet"
          body="Plan your time off and track approvals in one place."
          action={{ label: 'New Request', icon: Plus, onPress: () => undefined }}
        />
        <Skeleton height={20} width="60%" />
        <Skeleton height={56} radius={theme.radius.card} />
      </Section>

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Stop work for today?"
        subtitle="Check your day before you confirm."
        footer={
          <>
            <AppButton
              label="Confirm Stop Work"
              variant="destructive"
              icon={Square}
              iconFilled
              onPress={() => setSheet(false)}
            />
            <AppButton label="Keep working" variant="secondary" onPress={() => setSheet(false)} />
          </>
        }
      >
        <ListGroup>
          <SettingsRow icon={Clock} label="Worked" value="8:27 h" control="none" />
          <SettingsRow icon={Check} label="Break" value="0:45 h" control="none" />
        </ListGroup>
      </BottomSheet>
      <ConfirmDialog
        visible={dialog}
        title="Log out?"
        body="You’ll need your employee ID and password to sign in again. Entries saved on this device stay safe."
        confirmLabel="Log out"
        cancelLabel="Stay signed in"
        onConfirm={() => setDialog(false)}
        onCancel={() => setDialog(false)}
      />
      <DateRangeSheet
        visible={dates}
        onClose={() => setDates(false)}
        onApply={() => setDates(false)}
        workingDays={5}
        note="Weekends and public holidays are not counted."
      />
    </Screen>
  );
}
