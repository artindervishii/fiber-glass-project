package com.fiberglassaa.leave.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "One employee's row in the leave calendar; employees without leave have no days.")
public record LeaveCalendarEntry(
        EmployeeRef employee,
        @Schema(description = "Absent when the employee is in no team.") @Nullable IdName team,
        @Schema(description = "Public holidays of this region apply (see holidays).", example = "DE-SN")
        String holidayRegion,
        @Schema(description = "In date order.") List<LeaveCalendarDay> days) {
}
