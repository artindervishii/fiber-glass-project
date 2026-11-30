package com.fiberglassaa.timesheet;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.attendance.api.DayKind;
import com.fiberglassaa.timesheet.TimesheetCalculator.Day;
import com.fiberglassaa.timesheet.TimesheetCalculator.PeriodChecks;
import com.fiberglassaa.timesheet.api.DayStatus;
import com.fiberglassaa.timesheet.api.DayType;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class TimesheetPeriodChecksTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 27);

    @Test
    void missingMinutesCountOnlyFinishedPastWorkdays() {
        PeriodChecks checks = TimesheetCalculator.checks(List.of(
                day("2026-11-23", 480, 507, 0, false),
                day("2026-11-24", 480, 300, 0, false, DayStatus.INCOMPLETE),
                day("2026-11-25", 480, 0, 480, false),
                day("2026-11-26", 480, 0, 0, false, DayStatus.MISSING_CLOCK_OUT, DayStatus.INCOMPLETE),
                day("2026-11-27", 480, 120, 0, true),
                day("2026-11-28", 0, 0, 0, false),
                day("2026-11-30", 480, 0, 0, false)), TODAY);

        // 24th: 180 short, 26th: 480 short (missing clock-out counts nothing); overtime on the 23rd doesn't offset.
        assertThat(checks.missingMinutes()).isEqualTo(180 + 480);
        assertThat(checks.missingClockOutDays()).isEqualTo(1);
        assertThat(checks.incompleteDays()).isEqualTo(2);
        assertThat(checks.openIssueDays()).isEqualTo(1);
    }

    @Test
    void openIssuesAreDaysWithAMissingClockOutOrAReviewAndCorrectionsAreCountedApart() {
        PeriodChecks checks = TimesheetCalculator.checks(List.of(
                day("2026-11-23", 480, 480, 0, false, DayStatus.NEEDS_REVIEW),
                day("2026-11-24", 480, 0, 0, false, DayStatus.MISSING_CLOCK_OUT, DayStatus.CORRECTION_PENDING,
                        DayStatus.NEEDS_REVIEW, DayStatus.INCOMPLETE),
                day("2026-11-25", 480, 480, 0, false, DayStatus.CORRECTION_PENDING)), TODAY);

        assertThat(checks.openIssueDays()).isEqualTo(2);
        assertThat(checks.needsReviewDays()).isEqualTo(2);
        assertThat(checks.correctionPendingDays()).isEqualTo(2);
        assertThat(checks.missingClockOutDays()).isEqualTo(1);
    }

    @Test
    void aPeriodInTheFutureHasNothingMissing() {
        PeriodChecks checks = TimesheetCalculator.checks(List.of(day("2026-12-01", 480, 0, 0, false)), TODAY);

        assertThat(checks).isEqualTo(new PeriodChecks(0, 0, 0, 0, 0, 0));
    }

    private static Day day(String date, int target, int worked, int credited, boolean inProgress,
                           DayStatus... statuses) {
        return new Day(LocalDate.parse(date), target > 0 ? DayType.WORKDAY : DayType.WEEKEND, DayKind.RECORDED, null,
                null, null, null, inProgress, worked, credited, 0, target, Math.max(0, worked + credited - target),
                List.of(statuses), List.of());
    }
}
