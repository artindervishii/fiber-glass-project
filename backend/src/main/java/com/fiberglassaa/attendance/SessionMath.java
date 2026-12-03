package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.BreakPeriod;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * Worked and break time of a session, derived from its timestamps. Seconds are exact; minutes are
 * whole minutes rounded down, per session, so a day's total is the sum of what its sessions show.
 */
public final class SessionMath {

    private SessionMath() {
    }

    /** Break seconds inside [start, until]: closed breaks as recorded, a running break up to {@code until}. */
    public static long recordedBreakSeconds(Instant start, Instant until, List<BreakPeriod> breaks) {
        long total = 0;
        for (BreakPeriod period : breaks) {
            Instant from = later(period.startedAt(), start);
            Instant to = period.endedAt() == null ? until : earlier(period.endedAt(), until);
            if (to.isAfter(from)) {
                total += Duration.between(from, to).toSeconds();
            }
        }
        return total;
    }

    /** Break seconds in [start, until], or the corrected total when a correction set one. */
    public static long breakSeconds(Instant start, Instant until, List<BreakPeriod> breaks,
                                    @Nullable Integer breakOverrideMinutes) {
        long span = spanSeconds(start, until);
        long breakSeconds = breakOverrideMinutes != null
                ? breakOverrideMinutes * 60L
                : recordedBreakSeconds(start, until, breaks);
        return Math.min(span, breakSeconds);
    }

    /** Worked seconds in [start, until]: the span minus breaks. */
    public static long workedSeconds(Instant start, Instant until, List<BreakPeriod> breaks,
                                     @Nullable Integer breakOverrideMinutes) {
        return spanSeconds(start, until) - breakSeconds(start, until, breaks, breakOverrideMinutes);
    }

    /** End of the session for calculations: its end, or {@code asOf} while it runs. */
    public static Instant until(SessionView session, Instant asOf) {
        if (session.endedAt() != null) {
            return session.endedAt();
        }
        return later(asOf, session.startedAt());
    }

    /** Worked seconds as of {@code asOf}. A missing clock-out counts nothing until it is fixed. */
    public static long workedSeconds(SessionView session, Instant asOf) {
        if (session.missingClockOut()) {
            return 0;
        }
        return workedSeconds(session.startedAt(), until(session, asOf), session.breaks(),
                session.breakOverrideMinutes());
    }

    /**
     * Break seconds as of {@code asOf}. For a missing clock-out only breaks with a recorded end count: a break
     * still running when the session was stopped by the system has no known end and counts as nothing.
     */
    public static long breakSeconds(SessionView session, Instant asOf) {
        List<BreakPeriod> breaks = session.missingClockOut()
                ? session.breaks().stream().filter(period -> period.endedAt() != null).toList()
                : session.breaks();
        return breakSeconds(session.startedAt(), until(session, asOf), breaks, session.breakOverrideMinutes());
    }

    public static int workedMinutes(SessionView session, Instant asOf) {
        return minutes(workedSeconds(session, asOf));
    }

    public static int breakMinutes(SessionView session, Instant asOf) {
        return minutes(breakSeconds(session, asOf));
    }

    public static int minutes(long seconds) {
        return (int) (seconds / 60);
    }

    /**
     * Rest taken on a day for the statutory break rules: the sessions' breaks plus the gaps between
     * consecutive sessions (stopping at 12:00 and starting again at 12:30 is a 30-minute break).
     * {@code sessionsOfDay} are ordered by start.
     */
    public static long restSeconds(List<SessionView> sessionsOfDay, Instant asOf) {
        long total = 0;
        Instant previousEnd = null;
        for (SessionView session : sessionsOfDay) {
            if (session.missingClockOut()) {
                previousEnd = null;
                continue;
            }
            total += breakSeconds(session, asOf);
            if (previousEnd != null && session.startedAt().isAfter(previousEnd)) {
                total += Duration.between(previousEnd, session.startedAt()).toSeconds();
            }
            previousEnd = session.clockOutAt();
        }
        return total;
    }

    private static long spanSeconds(Instant start, Instant until) {
        return until.isAfter(start) ? Duration.between(start, until).toSeconds() : 0;
    }

    private static Instant later(Instant a, Instant b) {
        return a.isAfter(b) ? a : b;
    }

    private static Instant earlier(Instant a, Instant b) {
        return a.isBefore(b) ? a : b;
    }
}
