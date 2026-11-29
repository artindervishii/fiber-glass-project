package com.fiberglassaa.timesheet.api;

import com.fiberglassaa.attendance.api.DayKind;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record TimesheetDaySummary(
        @Schema(example = "2026-11-23") LocalDate date,
        DayType dayType,
        @Schema(description = "Calendar marker (Recorded, Leave, Day off, Open, today, future).") DayKind kind,
        @Nullable String holidayName,
        @Nullable LeaveInfo leave,
        @Nullable Instant firstStartAt,
        @Nullable Instant lastEndAt,
        @Schema(description = "A session of this day is still open.") boolean inProgress,
        @Schema(description = "Recorded work.") int workedMinutes,
        @Schema(description = "Paid leave credited for the day (\"Annual leave 8:00\").") int creditedMinutes,
        int breakMinutes,
        int targetMinutes,
        List<DayStatus> statuses) {
}
