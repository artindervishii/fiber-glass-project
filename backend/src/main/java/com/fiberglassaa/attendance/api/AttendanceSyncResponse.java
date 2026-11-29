package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

public record AttendanceSyncResponse(
        @Schema(description = "One result per submitted event, in request order.") List<AttendanceSyncResult> results,
        @Schema(description = "Attendance status after applying the batch.") AttendanceStatusResponse status) {
}
