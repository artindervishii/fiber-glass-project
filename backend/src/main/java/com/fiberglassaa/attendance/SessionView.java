package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.attendance.api.LocationStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Read model of one working session for other modules (timesheet, corrections). The ID is the ID of
 * the session's start event and stays the same when the day is recomputed.
 *
 * @param endedAt              set for STOPPED and AUTO_STOPPED; for AUTO_STOPPED it is the system stop, not a clock-out
 * @param overdue              open past the point where it would have been stopped (auto-stop disabled)
 * @param breaks               recorded breaks, oldest first; a running break has no end
 * @param breakOverrideMinutes total break set by an approved correction; replaces the recorded breaks in totals
 * @param needsReview          an event of the session waits for a supervisor
 * @param corrected            changed by an approved correction or a supervisor's decision
 */
public record SessionView(
        UUID id,
        UUID employeeId,
        LocalDate workDate,
        Instant startedAt,
        @Nullable Instant endedAt,
        SessionEndKind endKind,
        boolean overdue,
        @Nullable UUID jobSiteId,
        @Nullable LocationStatus startLocationStatus,
        @Nullable LocationStatus stopLocationStatus,
        @Nullable UUID stopEventId,
        List<BreakPeriod> breaks,
        @Nullable Integer breakOverrideMinutes,
        boolean limitConfirmed,
        boolean needsReview,
        boolean corrected) {

    public SessionView {
        breaks = List.copyOf(breaks);
    }

    public boolean open() {
        return endKind == SessionEndKind.OPEN;
    }

    /** No clock-out was recorded: ended by the system, or still open past its day. */
    public boolean missingClockOut() {
        return endKind == SessionEndKind.AUTO_STOPPED || (endKind == SessionEndKind.OPEN && overdue);
    }

    public boolean onBreak() {
        return open() && !breaks.isEmpty() && breaks.getLast().endedAt() == null;
    }

    /** The clock-out time, when there is one. */
    public @Nullable Instant clockOutAt() {
        return endKind == SessionEndKind.STOPPED ? endedAt : null;
    }

    public @Nullable Instant currentBreakStartedAt() {
        return onBreak() ? breaks.getLast().startedAt() : null;
    }
}
