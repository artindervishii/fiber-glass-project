package com.fiberglassaa.search.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One search hit. title/subtitle are ready to show; status and dates let the client add chips.")
public record SearchResult(
        SearchResultType type,
        UUID id,
        @Schema(description = "LEAVE_REQUEST: the request number; TIME_CORRECTION: the reason code "
                + "(FORGOT_TO_STOP …).", example = "Arben Krasniqi") String title,
        @Schema(description = "EMPLOYEE: employee number and team; PROJECT: code; JOB_SITE: project and city; "
                + "requests: the employee's name.", example = "FG-1042 · Fibre Crew Leipzig North")
        @Nullable String subtitle,
        @Schema(description = "Request status (PENDING …), project status (ACTIVE …), or INACTIVE for inactive "
                + "employees, teams and job sites.", example = "PENDING")
        @Nullable String status,
        @Schema(description = "Requests: the employee.") @Nullable EmployeeRef employee,
        @Schema(description = "Requests: the first day (leave) or the day (correction).") @Nullable LocalDate date) {
}
