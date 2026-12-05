package com.fiberglassaa.dashboard.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "Counts for the dashboard start page, within the caller's scope. Each part is present only "
        + "when the caller holds its permission with TEAM or ALL scope (site reports: sitereports.read); expect the "
        + "fields to grow with the design.")
public record DashboardOverviewResponse(
        @Schema(example = "2026-11-30T09:15:00Z") Instant generatedAt,
        @Schema(description = "attendance.read") @Nullable DashboardAttendance attendance,
        @Schema(description = "attendance.read: sessions without a clock-out (stopped by the system or still open "
                + "past their day), oldest included.", example = "2")
        @Nullable Integer missingClockOuts,
        @Schema(description = "attendance.resolve: attendance events waiting for review (own events not counted).",
                example = "1")
        @Nullable Integer attendanceReviews,
        @Schema(description = "corrections.approve: time corrections waiting for a decision (own requests not "
                + "counted).", example = "3")
        @Nullable Integer pendingCorrections,
        @Schema(description = "leave.approve: leave requests waiting for a decision (own requests not counted).",
                example = "4")
        @Nullable Integer pendingLeaveRequests,
        @Schema(description = "leave.read") @Nullable DashboardLeave leave,
        @Schema(description = "timesheets.read: overtime of the current ISO week under the company overtime rule.",
                example = "315")
        @Nullable Integer overtimeMinutesThisWeek,
        @Schema(description = "Qualifications and safety briefings: present when the caller may read either for "
                + "others.")
        @Nullable DashboardCompliance compliance,
        @Schema(description = "sitereports.read") @Nullable DashboardSiteReports siteReports) {
}
