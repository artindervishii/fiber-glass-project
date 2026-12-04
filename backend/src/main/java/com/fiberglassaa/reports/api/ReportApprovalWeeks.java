package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;

/**
 * The weeks of a report's period with their review status and whether the chosen {@link ReportApproval} lets them
 * through, for "Weeks 45 – 47 approved" and "Week 48 is not in this export". A timesheet is one employee's week.
 * Nothing is left out beyond what the approval option does.
 */
@Schema(description = "The weeks of the period: review status over the report's employees and whether the chosen "
        + "approval option includes them. A timesheet is one employee's week.")
public record ReportApprovalWeeks(
        @Schema(description = "The approval option the figures are for (the default when none was chosen).")
        ReportApproval approval,
        @Schema(description = "Employees of the report.", example = "48") long employees,
        @Schema(description = "Timesheets of the period: employees times weeks.", example = "240") long timesheets,
        @Schema(description = "Of those, approved ones.", example = "144") long approvedTimesheets,
        @Schema(description = "Of those, timesheets the approval option includes.", example = "144")
        long includedTimesheets,
        @Schema(description = "Every ISO week touching the period, oldest first.") List<Week> weeks) {

    @Schema(name = "ReportApprovalWeek", description = "One ISO week of the period.")
    public record Week(
            @Schema(description = "ISO week.", example = "2026-W48") String week,
            @Schema(description = "Its Monday, possibly before the period.", example = "2026-11-23") LocalDate weekStart,
            @Schema(description = "First day of the week within the period.", example = "2026-11-23") LocalDate from,
            @Schema(description = "Last day of the week within the period.", example = "2026-11-29") LocalDate to,
            @Schema(description = "False while the week is still running (its Sunday is today or later in the "
                    + "company time zone).") boolean ended,
            ReportWeekStatus status,
            @Schema(description = "Employees of the report, one timesheet each.", example = "48") int timesheets,
            @Schema(example = "0") int approved,
            @Schema(description = "Approved before, then changed: waiting for review again.", example = "0")
            int reopened,
            @Schema(example = "0") int clarificationRequested,
            @Schema(example = "48") int notReviewed,
            @Schema(description = "Timesheets of this week the approval option includes.", example = "0")
            int includedTimesheets,
            ReportWeekInclusion inclusion) {
    }
}
