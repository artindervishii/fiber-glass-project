package com.fiberglassaa.identity.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Employee with account, schedule and team details (management view).")
public record EmployeeResponse(
        UUID id,
        @Schema(example = "FG-1042") String employeeNumber,
        @Schema(example = "Arben") String firstName,
        @Schema(example = "Krasniqi") String lastName,
        @Schema(example = "Arben Krasniqi") String displayName,
        @Nullable String email,
        @Nullable String phone,
        @Nullable String jobTitle,
        @Schema(example = "Europe/Berlin") String timeZone,
        @Schema(example = "DE-SN") String holidayRegion,
        WorkScheduleRef workSchedule,
        @Nullable IdName team,
        List<IdName> supervisedTeams,
        @Schema(description = "Role codes of the employee's account.") List<String> roles,
        boolean active,
        @Nullable AccountInfo account,
        @Nullable LocalDate hiredOn,
        @Nullable LocalDate leftOn,
        Instant createdAt,
        Instant updatedAt,
        @Schema(description = "Send back on update (optimistic locking).") long version) {
}
