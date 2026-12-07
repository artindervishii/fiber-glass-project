package com.fiberglassaa.identity.api;

import com.fiberglassaa.attendance.api.AttendanceState;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Employee row in lists.")
public record EmployeeSummaryResponse(
        UUID id,
        @Schema(example = "FG-1042") String employeeNumber,
        @Schema(example = "Arben") String firstName,
        @Schema(example = "Krasniqi") String lastName,
        @Schema(example = "Arben Krasniqi") String displayName,
        @Nullable String email,
        @Nullable String jobTitle,
        @Nullable IdName team,
        boolean active,
        @Schema(description = "The work schedule the targets come from.") @Nullable WorkScheduleRef workSchedule,
        @Schema(description = "The first supervisor of the employee's active team, by name; absent without one.")
        @Nullable EmployeeRef supervisor,
        @Schema(description = "Current state, as on the live attendance status (a session that crossed midnight "
                + "still counts). Present only when the caller may read this employee's attendance.")
        @Nullable AttendanceState attendanceState,
        @Schema(description = "How far the login account is set up; absent without an account.")
        @Nullable AccountSetupState setupState) {
}
