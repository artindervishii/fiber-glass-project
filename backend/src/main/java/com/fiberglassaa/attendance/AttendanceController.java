package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventStatusRequest;
import com.fiberglassaa.attendance.api.AttendanceEventVerdict;
import com.fiberglassaa.attendance.api.AttendanceStatusResponse;
import com.fiberglassaa.attendance.api.AttendanceSyncRequest;
import com.fiberglassaa.attendance.api.AttendanceSyncResponse;
import com.fiberglassaa.common.api.ApiPaths;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me/attendance")
@Tag(name = "Attendance", description = "Own attendance: status snapshot and offline event sync.")
public class AttendanceController {

    private final AttendanceStatusService status;
    private final AttendanceSyncService sync;

    AttendanceController(AttendanceStatusService status, AttendanceSyncService sync) {
        this.status = status;
        this.sync = sync;
    }

    @GetMapping("/status")
    @Operation(summary = "Get my attendance status")
    public AttendanceStatusResponse getMyAttendanceStatus() {
        return status.myStatus();
    }

    @PostMapping("/events/sync")
    @Operation(summary = "Upload attendance events from the device outbox",
            description = "Idempotent per clientEventId. Per-event outcomes; the batch only fails on auth or validation. "
                    + "A replay of an event that counts returns DUPLICATE; a replay of a rejected or flagged event "
                    + "returns that verdict again.")
    public AttendanceSyncResponse syncMyAttendanceEvents(@Valid @RequestBody AttendanceSyncRequest request) {
        return sync.sync(request);
    }

    @PostMapping("/events/status")
    @Operation(summary = "Get the current verdict of my synced events",
            description = "For events the app still shows as in review: returns ACCEPTED, REJECTED or NEEDS_REVIEW "
                    + "after any supervisor decision, in request order. Only the caller's own events; unknown IDs are "
                    + "left out. At most 200 IDs.")
    public List<AttendanceEventVerdict> getMyAttendanceEventVerdicts(
            @Valid @RequestBody AttendanceEventStatusRequest request) {
        return sync.verdicts(request);
    }
}
