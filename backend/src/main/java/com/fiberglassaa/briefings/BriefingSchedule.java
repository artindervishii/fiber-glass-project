package com.fiberglassaa.briefings;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import org.jspecify.annotations.Nullable;

/**
 * Date rules of safety briefings, in the company time zone: when a recipient is overdue and when the next round of
 * a repeating briefing is due.
 */
final class BriefingSchedule {

    private BriefingSchedule() {
    }

    /** A pending recipient is overdue from the day after the due date. */
    static boolean overdue(boolean confirmed, LocalDate dueOn, LocalDate today) {
        return !confirmed && today.isAfter(dueOn);
    }

    /** The day the next round is published: the publishing day plus the repeat interval, or null without one. */
    static @Nullable LocalDate nextRoundOn(@Nullable LocalDate publishedOn, @Nullable Integer repeatEveryMonths) {
        if (publishedOn == null || repeatEveryMonths == null) {
            return null;
        }
        return publishedOn.plusMonths(repeatEveryMonths);
    }

    /** Whether the next round is due today (or was due earlier and has not been created). */
    static boolean roundDue(@Nullable LocalDate publishedOn, @Nullable Integer repeatEveryMonths, LocalDate today) {
        LocalDate next = nextRoundOn(publishedOn, repeatEveryMonths);
        return next != null && !next.isAfter(today);
    }

    /** The next round's due date keeps the original gap between publishing and the due date (at least today). */
    static LocalDate successorDueOn(LocalDate publishedOn, LocalDate dueOn, LocalDate today) {
        long gap = Math.max(0, ChronoUnit.DAYS.between(publishedOn, dueOn));
        return today.plusDays(gap);
    }
}
