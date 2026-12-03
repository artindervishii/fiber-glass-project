import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { haptics, showToast } from '@/components';
import { requestPushPermission } from '@/features/notifications';
import { attachAddress, type LocationInput, type OutboxEvent } from '@/offline/outbox';

import {
  recordBreakEnd,
  recordBreakStart,
  recordLimitConfirmed,
  recordVoid,
  recordWorkStart,
  recordWorkStop,
  refreshLocalNotifications,
} from './actions';
import type { JobSiteRef } from './derive';
import {
  captureFix,
  captureStopFix,
  askToEnableLocation,
  ensureLocationPermission,
  formatAddress,
  getLocationPermission,
  locationServicesEnabled,
  reverseGeocode,
  START_FIX_TIMEOUT_MS,
  STOP_FIX_TIMEOUT_MS,
  type FixResult,
  type ShortAddress,
} from './location';
import { useStopRequest } from './notificationActions';
import { markNotificationQuestionAnswered, shouldAskForNotifications } from './notifications';
import type { StopLocationState } from './components/StopWorkSheet';
import type { AttendanceModel } from './useAttendanceModel';

/** Time to wait for the street address before the start goes out without it (it is saved already). */
const ADDRESS_WAIT_MS = 2500;
/** At the 10-hour check the stop does not wait for a slow fix longer than this. */
const LIMIT_STOP_FIX_MS = 3000;
/** Confirm Stop waits this long for a fix still in progress, then saves without it. */
const STOP_CONFIRM_GRACE_MS = 1500;

export type FlowSheet =
  | {
      kind: 'started';
      event: OutboxEvent;
      captured: boolean;
      /** Without a position while the company requires one: the supervisor confirms the site. */
      flagged: boolean;
      accuracyMeters?: number;
      address: ShortAddress | null;
    }
  | { kind: 'gps'; reason: 'timeout' | 'servicesOff' | 'error' }
  | { kind: 'permission' }
  | { kind: 'stop' }
  | { kind: 'limit' }
  | { kind: 'sites' }
  | { kind: 'notify' };

export type LimitBusy = 'stop' | 'earlier' | 'confirm' | null;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stopLocationInput(fix: FixResult | null, address: string | null): LocationInput {
  if (!fix) return { status: 'UNAVAILABLE' };
  if (fix.kind === 'captured') return { ...fix.location, ...(address ? { address } : {}) };
  return { status: fix.kind === 'denied' ? 'PERMISSION_DENIED' : 'UNAVAILABLE' };
}

/**
 * Start, break, resume and stop as drawn in flows 2, 3, 9 and 11. Each action is written to the
 * outbox by `actions.ts` before anything else happens; this hook only runs the UI around it.
 */
export function useWorkFlow(params: {
  userId: string | null;
  model: AttendanceModel;
  jobSite: JobSiteRef | null;
}) {
  const { userId, model, jobSite } = params;
  const { t } = useTranslation('attendance');
  const [sheet, setSheet] = useState<FlowSheet | null>(null);
  const [starting, setStarting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [stopLocation, setStopLocation] = useState<StopLocationState>({ kind: 'locating' });
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [limitBusy, setLimitBusy] = useState<LimitBusy>(null);
  /** Tap time of the start in progress: the start is recorded at the moment Start Work was tapped. */
  const startTapAt = useRef<number | null>(null);
  const stopFix = useRef<Promise<FixResult> | null>(null);
  const stopFixResult = useRef<FixResult | null>(null);
  const stopAddress = useRef<string | null>(null);
  /** Session (by start) whose "Still working?" was answered on this screen. */
  const [limitAnsweredFor, setLimitAnsweredFor] = useState<number | null>(null);
  const askNotifyAfterStart = useRef(false);

  const commitStart = useCallback(
    (location: LocationInput, coords?: { latitude: number; longitude: number; accuracyMeters?: number }) => {
      if (!userId) return;
      const tapAt = startTapAt.current ?? Date.now();
      let releaseSync: () => void = () => undefined;
      const addressSettled = new Promise<void>((resolve) => {
        releaseSync = resolve;
      });
      const event = recordWorkStart(
        userId,
        { ...(jobSite ? { jobSite } : {}), location },
        { nowMs: tapAt, syncAfter: Promise.race([addressSettled, wait(ADDRESS_WAIT_MS)]) },
      );
      startTapAt.current = null;
      if (!event) {
        releaseSync();
        return;
      }
      haptics.success();
      setSheet({
        kind: 'started',
        event,
        captured: location.status === 'CAPTURED',
        flagged: location.status !== 'CAPTURED' && (model.derived.rules?.locationRequiredToStart ?? true),
        ...(coords?.accuracyMeters !== undefined ? { accuracyMeters: coords.accuracyMeters } : {}),
        address: null,
      });
      if (!coords) {
        releaseSync();
        return;
      }
      void reverseGeocode(coords).then((address) => {
        if (address) {
          attachAddress(userId, event.clientEventId, formatAddress(address));
          setSheet((current) =>
            current?.kind === 'started' && current.event.clientEventId === event.clientEventId
              ? { ...current, address }
              : current,
          );
        }
        releaseSync();
      });
      void shouldAskForNotifications(userId).then((ask) => {
        askNotifyAfterStart.current = ask;
      });
    },
    [userId, jobSite, model.derived.rules],
  );

  const locateAndStart = useCallback(async () => {
    const fix = await captureFix(START_FIX_TIMEOUT_MS);
    if (fix.kind === 'captured') {
      setSheet(null);
      commitStart(fix.location, fix.coords);
    } else if (fix.kind === 'denied') {
      haptics.warning();
      setSheet({ kind: 'permission' });
    } else if (!(model.derived.rules?.locationRequiredToStart ?? true)) {
      // Location is optional for this company: record the start without it.
      setSheet(null);
      commitStart({ status: 'UNAVAILABLE' });
    } else {
      haptics.warning();
      setSheet({ kind: 'gps', reason: fix.reason });
    }
  }, [commitStart, model.derived.rules]);

  /** Start Work: permission → one GPS fix (2–5 s) → saved. Policy decides what happens without location. */
  const start = useCallback(async () => {
    if (!userId || starting) return;
    startTapAt.current = Date.now();
    const required = model.derived.rules?.locationRequiredToStart ?? true;
    // Location switched off on the phone: asking for permission now would only bring up the
    // system's own dialog, so go straight to "We can't find your location" (Try again / flag).
    if (!(await locationServicesEnabled())) {
      if (!required) {
        commitStart({ status: 'UNAVAILABLE' });
        return;
      }
      haptics.warning();
      setSheet({ kind: 'gps', reason: 'servicesOff' });
      return;
    }
    const permission = await ensureLocationPermission();
    if (permission.status !== 'granted') {
      if (required) {
        haptics.warning();
        setSheet({ kind: 'permission' });
        return;
      }
      commitStart({ status: 'PERMISSION_DENIED' });
      return;
    }
    setStarting(true);
    try {
      await locateAndStart();
    } finally {
      setStarting(false);
    }
  }, [userId, starting, model.derived.rules, commitStart, locateAndStart]);

  const retryFix = useCallback(async () => {
    setRetrying(true);
    try {
      if (!(await locationServicesEnabled())) await askToEnableLocation();
      const permission = await ensureLocationPermission();
      if (permission.status !== 'granted') {
        haptics.warning();
        setSheet({ kind: 'permission' });
        return;
      }
      await locateAndStart();
    } finally {
      setRetrying(false);
    }
  }, [locateAndStart]);

  const startFlagged = useCallback(() => {
    setSheet(null);
    commitStart({ status: 'UNAVAILABLE' });
  }, [commitStart]);

  const closeStarted = useCallback(() => {
    // First start: ask for notifications with a one-line reason, right after the sheet.
    if (askNotifyAfterStart.current) {
      askNotifyAfterStart.current = false;
      setSheet({ kind: 'notify' });
      return;
    }
    setSheet((current) => (current?.kind === 'started' ? null : current));
  }, []);

  const undoStart = useCallback(() => {
    if (!userId || sheet?.kind !== 'started') return;
    recordVoid(userId, sheet.event.clientEventId);
    askNotifyAfterStart.current = false;
    setSheet(null);
    showToast({ message: t('started.undone'), tone: 'info' });
  }, [userId, sheet, t]);

  const startBreak = useCallback(() => {
    if (userId) recordBreakStart(userId);
  }, [userId]);

  const resume = useCallback(() => {
    if (userId) recordBreakEnd(userId);
  }, [userId]);

  /** Stop Work opens the confirmation; the end position is taken meanwhile, so Confirm never waits long. */
  const openStop = useCallback(() => {
    setSheet({ kind: 'stop' });
    setStopLocation({ kind: 'locating' });
    stopFixResult.current = null;
    stopAddress.current = null;
    const fix = getLocationPermission().then((permission) =>
      permission.status === 'granted' ? captureStopFix(STOP_FIX_TIMEOUT_MS) : ({ kind: 'denied' } as const),
    );
    stopFix.current = fix;
    void fix.then(async (result) => {
      if (stopFix.current !== fix) return;
      stopFixResult.current = result;
      if (result.kind === 'captured') {
        setStopLocation({ kind: 'captured', address: null });
        const address = await reverseGeocode(result.coords);
        if (stopFix.current === fix && address) {
          stopAddress.current = formatAddress(address);
          setStopLocation({ kind: 'captured', address: stopAddress.current });
        }
      } else {
        setStopLocation({ kind: result.kind === 'denied' ? 'denied' : 'unavailable' });
      }
    });
  }, []);

  const keepWorking = useCallback(() => {
    stopFix.current = null;
    setSheet(null);
  }, []);

  const goToCompleted = useCallback(() => {
    router.push('/attendance/completed');
  }, []);

  const confirmStop = useCallback(async () => {
    if (!userId) return;
    const tapAt = Date.now();
    setConfirmingStop(true);
    try {
      if (!stopFixResult.current && stopFix.current) {
        await Promise.race([stopFix.current, wait(STOP_CONFIRM_GRACE_MS)]);
      }
      const event = recordWorkStop(
        userId,
        { location: stopLocationInput(stopFixResult.current, stopAddress.current) },
        { nowMs: tapAt },
      );
      stopFix.current = null;
      setSheet(null);
      if (event) {
        haptics.success();
        goToCompleted();
      }
    } finally {
      setConfirmingStop(false);
    }
  }, [userId, goToCompleted]);

  const stopAtLimit = useCallback(
    async (then: 'completed' | 'correction') => {
      if (!userId) return;
      const tapAt = Date.now();
      setLimitBusy(then === 'completed' ? 'stop' : 'earlier');
      try {
        const permission = await getLocationPermission();
        const fix =
          permission.status === 'granted'
            ? await captureStopFix(LIMIT_STOP_FIX_MS)
            : ({ kind: 'denied' } as const);
        const startDate = model.derived.session?.date ?? model.derived.today;
        const sessionId = model.derived.session?.serverId;
        const event = recordWorkStop(userId, { location: stopLocationInput(fix, null) }, { nowMs: tapAt });
        setLimitAnsweredFor(model.derived.session?.startMs ?? null);
        setSheet(null);
        if (!event) return;
        haptics.success();
        if (then === 'completed') goToCompleted();
        else {
          // The correction form for that day, with the reason preselected.
          router.push({
            pathname: '/hours/correction',
            params: { date: startDate, reason: 'FORGOT_TO_STOP', ...(sessionId ? { sessionId } : {}) },
          });
        }
      } finally {
        setLimitBusy(null);
      }
    },
    [userId, model.derived.session, model.derived.today, goToCompleted],
  );

  const confirmStillWorking = useCallback(() => {
    if (!userId) return;
    recordLimitConfirmed(userId);
    setLimitAnsweredFor(model.derived.session?.startMs ?? null);
    setSheet(null);
  }, [userId, model.derived.session]);

  // The daily limit opens "Still working?" once per session until it is answered.
  const limitCheck = model.flags.flags.has('LIMIT_CHECK');
  const sessionStart = model.derived.session?.startMs ?? null;
  const limitOpen =
    limitCheck &&
    sessionStart !== null &&
    limitAnsweredFor !== sessionStart &&
    (sheet === null || sheet.kind === 'limit');
  useEffect(() => {
    if (limitOpen) haptics.warning();
  }, [limitOpen]);

  // Stop on the lock-screen notification opens the app on the confirmation.
  const running = model.phase === 'working' || model.phase === 'onBreak';
  useEffect(() => {
    const handle = () => {
      if (useStopRequest.getState().requestedAt === null) return;
      useStopRequest.setState({ requestedAt: null });
      if (running) openStop();
    };
    const unsubscribe = useStopRequest.subscribe(handle);
    // A press that arrived before Home was on screen (the app was opened by it).
    const pending = setTimeout(handle, 0);
    return () => {
      clearTimeout(pending);
      unsubscribe();
    };
  }, [running, openStop]);

  const allowNotifications = useCallback(async () => {
    setSheet(null);
    if (!userId) return;
    markNotificationQuestionAnswered(userId);
    // One system dialog; the notifications feature also registers the device for push.
    if (await requestPushPermission(userId)) await refreshLocalNotifications(userId);
  }, [userId]);

  const declineNotifications = useCallback(() => {
    if (userId) markNotificationQuestionAnswered(userId);
    setSheet(null);
  }, [userId]);

  return {
    sheet,
    setSheet,
    limitOpen,
    starting,
    retrying,
    stopLocation,
    confirmingStop,
    limitBusy,
    start,
    retryFix,
    startFlagged,
    closeStarted,
    undoStart,
    startBreak,
    resume,
    openStop,
    keepWorking,
    confirmStop,
    stopNowAtLimit: () => stopAtLimit('completed'),
    stoppedEarlier: () => stopAtLimit('correction'),
    confirmStillWorking,
    openSettings: () => {
      setSheet(null);
      void Linking.openSettings();
    },
    allowNotifications,
    declineNotifications,
  };
}
