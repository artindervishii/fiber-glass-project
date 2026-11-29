package com.fiberglassaa.timesheet.api;

import com.fiberglassaa.attendance.api.DayKind;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record TimesheetDayResponse(
        UUID employeeId,
        LocalDate date,
        @Schema(example = "Europe/Berlin") String timeZone,
        DayType dayType,
        DayKind kind,
        @Nullable String holidayName,
        @Nullable LeaveInfo leave,
        int targetMinutes,
        int workedMinutes,
        int creditedMinutes,
        int breakMinutes,
        int overtimeMinutes,
        @Schema(description = "Sessions that started on this day, oldest first.") List<WorkSessionResponse> sessions,
        List<CorrectionRef> corrections,
        @Schema(description = "For a missing clock-out: when the crew at the same job site clocked out (\"Crew 4 stopped at 16:20\").")
        @Nullable Instant suggestedEndAt,
        List<DayStatus> statuses) {
}
