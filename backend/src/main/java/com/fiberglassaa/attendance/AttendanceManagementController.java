package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventResponse;
import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.ResolveAttendanceEventRequest;
import com.fiberglassaa.attendance.api.TeamMemberStatusResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/attendance")
@Tag(name = "Attendance management", description = "Live status and event review for supervisors and HR (attendance.read.*, attendance.resolve.*).")
public class AttendanceManagementController {

    private final AttendanceStatusService status;
    private final AttendanceEventService events;

    AttendanceManagementController(AttendanceStatusService status, AttendanceEventService events) {
        this.status = status;
        this.events = events;
    }

    @GetMapping("/status")
    @Operation(summary = "Live attendance status of employees",
            description = "Scoped to supervised teams unless attendance.read.all. Sort: displayName.")
    public PageResponse<TeamMemberStatusResponse> listAttendanceStatus(@RequestParam(required = false) @Nullable UUID teamId,
                                                                       @ParameterObject Pageable pageable) {
        return status.teamStatus(teamId, pageable);
    }

    @GetMapping("/events")
    @Operation(summary = "List stored attendance events",
            description = "Typically status=NEEDS_REVIEW. Newest first; sort: occurredAt, receivedAt. Viewing is audited.")
    public PageResponse<AttendanceEventResponse> listAttendanceEvents(
            @RequestParam(required = false) @Nullable AttendanceEventStatus status,
            @RequestParam(required = false) @Nullable UUID employeeId,
            @ParameterObject Pageable pageable) {
        return events.list(status, employeeId, pageable);
    }

    @GetMapping("/events/{eventId}")
    @Operation(summary = "Get one stored attendance event",
            description = "The same item as the list, for links to an event. Needs attendance.read for the team or "
                    + "all employees; an event outside the caller's scope is NOT_FOUND. Viewing is audited.")
    public AttendanceEventResponse getAttendanceEvent(@PathVariable UUID eventId) {
        return events.get(eventId);
    }

    @PostMapping("/events/{eventId}/resolve")
    @Operation(summary = "Resolve an event that needs review",
            description = "Recomputes the affected day. CONFLICT unless the event needs review; a system stop can only be accepted.")
    public AttendanceEventResponse resolveAttendanceEvent(@PathVariable UUID eventId,
                                                          @Valid @RequestBody ResolveAttendanceEventRequest request) {
        return events.resolve(eventId, request);
    }
}
