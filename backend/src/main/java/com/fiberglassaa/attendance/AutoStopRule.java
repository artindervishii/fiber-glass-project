package com.fiberglassaa.attendance;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/**
 * When the server ends an open session that was never stopped (policy {@code autoStopUnconfirmedAtMidnight}),
 * or, with that policy off, when the session starts to count as a missing clock-out.
 *
 * <p>At midnight ending the session's start day (employee time zone) when the session is unconfirmed
 * (the "Still working?" check was not answered) and the day reached the daily limit by then. Otherwise
 * at midnight ending the following day, so a night shift that started late is not cut at its first
 * midnight and no session ever runs past the end of the day after it started.
 */
public final class AutoStopRule {

    private AutoStopRule() {
    }

    /** First instant of the day after {@code date} in the zone (DST-safe). */
    public static Instant endOfDay(LocalDate date, ZoneId zone) {
        return date.plusDays(1).atStartOfDay(zone).toInstant();
    }

    public static Instant dueAt(LocalDate workDate, boolean limitConfirmed, long dayWorkedSecondsAtEndOfStartDay,
                                ZoneId zone, int dailyLimitMinutes) {
        Instant endOfStartDay = endOfDay(workDate, zone);
        if (!limitConfirmed && dayWorkedSecondsAtEndOfStartDay >= dailyLimitMinutes * 60L) {
            return endOfStartDay;
        }
        return endOfDay(workDate.plusDays(1), zone);
    }

    /** {@link #dueAt(LocalDate, boolean, long, ZoneId, int)} for an open session and the other sessions of its day. */
    public static Instant dueAt(SessionView open, List<SessionView> sessionsOfDay, ZoneId zone, int dailyLimitMinutes) {
        Instant endOfStartDay = endOfDay(open.workDate(), zone);
        long worked = open.startedAt().isBefore(endOfStartDay)
                ? SessionMath.workedSeconds(open.startedAt(), endOfStartDay, open.breaks(), open.breakOverrideMinutes())
                : 0;
        for (SessionView other : sessionsOfDay) {
            if (!other.id().equals(open.id()) && other.workDate().equals(open.workDate())
                    && other.endKind() == SessionEndKind.STOPPED) {
                worked += SessionMath.workedSeconds(other, other.startedAt());
            }
        }
        return dueAt(open.workDate(), open.limitConfirmed(), worked, zone, dailyLimitMinutes);
    }
}
