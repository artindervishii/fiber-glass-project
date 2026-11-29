package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceStatusResponse;
import com.fiberglassaa.attendance.api.AttendanceSyncRequest;
import com.fiberglassaa.attendance.api.AttendanceSyncResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.error.ApiException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me/attendance")
@Tag(name = "Attendance", description = "Own attendance: status snapshot and offline event sync.")
public class AttendanceController {

    @GetMapping("/status")
    @Operation(summary = "Get my attendance status")
    public AttendanceStatusResponse getMyAttendanceStatus() {
        throw ApiException.notImplemented();
    }

    @PostMapping("/events/sync")
    @Operation(summary = "Upload attendance events from the device outbox",
            description = "Idempotent per clientEventId. Per-event outcomes; the batch only fails on auth or validation.")
    public AttendanceSyncResponse syncMyAttendanceEvents(@Valid @RequestBody AttendanceSyncRequest request) {
        throw ApiException.notImplemented();
    }
}
