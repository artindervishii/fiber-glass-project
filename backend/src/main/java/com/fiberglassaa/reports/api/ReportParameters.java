package com.fiberglassaa.reports.api;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Filters of a report run; which ones apply and which are required is in the report's definition. "
        + "Others are ignored.")
public record ReportParameters(
        @Nullable LocalDate from,
        @Schema(description = "Inclusive.") @Nullable LocalDate to,
        @Nullable UUID teamId,
        @Nullable UUID employeeId,
        @Schema(description = "Matches name, employee number or email.") @Nullable @Size(max = 100) String search,
        @Schema(description = "Only active (true) or inactive (false) employees.") @Nullable Boolean active,
        @Schema(description = "LEAVE_REQUESTS only.") @Nullable LeaveRequestStatus leaveStatus,
        @Schema(description = "LEAVE_REQUESTS only.") @Nullable LeaveType leaveType,
        @Schema(description = "LEAVE_BALANCES only.", example = "2026") @Nullable @Min(2000) @Max(2100) Integer year,
        @Schema(description = "PROJECT_HOURS only: sessions at the job sites of this project.") @Nullable UUID projectId,
        @Schema(description = "MONTHLY_TIMESHEETS and PAYROLL_PREPARATION: which weeks of the weekly hours review "
                + "are included; absent means the definition's defaultValue (APPROVED_ONLY).")
        @Nullable ReportApproval approval) {
}
