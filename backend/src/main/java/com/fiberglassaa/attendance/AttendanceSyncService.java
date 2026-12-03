package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventInput;
import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.AttendanceEventStatusRequest;
import com.fiberglassaa.attendance.api.AttendanceEventVerdict;
import com.fiberglassaa.attendance.api.EventVerdictStatus;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.attendance.api.AttendanceSyncRequest;
import com.fiberglassaa.attendance.api.AttendanceSyncResponse;
import com.fiberglassaa.attendance.api.AttendanceSyncResult;
import com.fiberglassaa.attendance.api.LocationInput;
import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.attendance.api.SyncResultStatus;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.events.AttendanceDaysChanged;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Receives the device outbox. Every event is stored (valid or not) before anything else, replays of a
 * clientEventId return the stored result, the employee's lock serialises concurrent batches, and the
 * affected days are recomputed from occurredAt. The batch itself only fails on auth or validation.
 */
@Service
public class AttendanceSyncService {

    private static final Logger log = LoggerFactory.getLogger(AttendanceSyncService.class);

    private final AccessScope accessScope;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final AssignmentDirectory assignments;
    private final AttendanceEventRepository events;
    private final AttendanceLocks locks;
    private final AttendanceProjection projection;
    private final AttendanceStatusService status;
    private final ApplicationEventPublisher publisher;
    private final Clock clock;

    AttendanceSyncService(AccessScope accessScope, EmployeeDirectory employees, CompanySettingsService settings,
                          AssignmentDirectory assignments, AttendanceEventRepository events, AttendanceLocks locks,
                          AttendanceProjection projection, AttendanceStatusService status,
                          ApplicationEventPublisher publisher, Clock clock) {
        this.accessScope = accessScope;
        this.employees = employees;
        this.settings = settings;
        this.assignments = assignments;
        this.events = events;
        this.locks = locks;
        this.projection = projection;
        this.status = status;
        this.publisher = publisher;
        this.clock = clock;
    }

    @Transactional
    public AttendanceSyncResponse sync(AttendanceSyncRequest request) {
        UUID employeeId = accessScope.requireSelf(GlobalPermission.ATTENDANCE_RECORD);
        EmployeeInfo employee = employees.get(employeeId);
        AttendancePolicy policy = settings.attendancePolicy();
        locks.lock(employeeId);

        Instant receivedAt = clock.instant();
        long skewSeconds = Duration.between(receivedAt, request.sentAt()).toSeconds();
        boolean largeSkew = Math.abs(skewSeconds) > policy.largeClockSkewMinutes() * 60L;

        Set<UUID> clientIds = new LinkedHashSet<>();
        request.events().forEach(event -> clientIds.add(event.clientEventId()));
        Map<UUID, AttendanceEvent> byClientId = new HashMap<>();
        events.findByEmployeeIdAndClientEventIdIn(employeeId, clientIds)
                .forEach(event -> byClientId.put(event.getClientEventId(), event));
        Set<UUID> stored = Set.copyOf(byClientId.keySet());

        List<AttendanceEvent> created = new ArrayList<>();
        Instant from = null;
        for (AttendanceEventInput input : request.events()) {
            if (byClientId.containsKey(input.clientEventId())) {
                continue;
            }
            AttendanceEvent event = events.save(newEvent(input, employee, policy, request, receivedAt, skewSeconds,
                    largeSkew));
            byClientId.put(input.clientEventId(), event);
            created.add(event);
            from = AttendanceProjection.earliest(from, event.getEffectiveAt());
        }

        Set<UUID> problems = new LinkedHashSet<>();
        if (from != null) {
            problems.addAll(projection.recompute(employeeId, employee.timeZone(), policy, from).newProblemEventIds());
        }
        for (AttendanceEvent event : created) {
            if (event.getStatus() == AttendanceEventStatus.REJECTED
                    || event.getStatus() == AttendanceEventStatus.NEEDS_REVIEW) {
                problems.add(event.getId());
            }
        }

        List<AttendanceSyncResult> results = new ArrayList<>();
        Set<UUID> answered = new HashSet<>();
        for (AttendanceEventInput input : request.events()) {
            boolean replay = stored.contains(input.clientEventId()) || !answered.add(input.clientEventId());
            results.add(result(byClientId.get(input.clientEventId()), replay));
        }
        if (!problems.isEmpty()) {
            publisher.publishEvent(new AttendanceSyncProblem(employeeId, List.copyOf(problems)));
        }
        Set<LocalDate> changedDays = new HashSet<>();
        for (AttendanceEvent event : created) {
            if (event.getWorkDate() != null) {
                changedDays.add(event.getWorkDate());
            }
        }
        if (!changedDays.isEmpty()) {
            publisher.publishEvent(new AttendanceDaysChanged(employeeId, changedDays));
        }
        log.info("Attendance sync: employee={} events={} new={} problems={} skewSeconds={}", employeeId,
                request.events().size(), created.size(), problems.size(), skewSeconds);
        return new AttendanceSyncResponse(results, status.snapshot(employee, policy));
    }

    /**
     * Current verdicts of the caller's own events, in request order; unknown IDs and other employees' events
     * are left out. Lets the app learn a supervisor's decision on events it still shows as in review.
     */
    @Transactional(readOnly = true)
    public List<AttendanceEventVerdict> verdicts(AttendanceEventStatusRequest request) {
        UUID employeeId = accessScope.requireSelf(GlobalPermission.ATTENDANCE_RECORD);
        Set<UUID> requested = new LinkedHashSet<>(request.clientEventIds());
        Map<UUID, AttendanceEvent> byClientId = new HashMap<>();
        events.findByEmployeeIdAndClientEventIdIn(employeeId, requested)
                .forEach(event -> byClientId.put(event.getClientEventId(), event));
        List<AttendanceEventVerdict> verdicts = new ArrayList<>();
        for (UUID clientEventId : requested) {
            AttendanceEvent event = byClientId.get(clientEventId);
            if (event != null) {
                verdicts.add(switch (event.getStatus()) {
                    case ACCEPTED, VOIDED -> new AttendanceEventVerdict(clientEventId, EventVerdictStatus.ACCEPTED, null);
                    case REJECTED -> new AttendanceEventVerdict(clientEventId, EventVerdictStatus.REJECTED,
                            event.getCode());
                    case NEEDS_REVIEW -> new AttendanceEventVerdict(clientEventId, EventVerdictStatus.NEEDS_REVIEW,
                            event.getCode());
                });
            }
        }
        return verdicts;
    }

    /**
     * The stored result for an event. A replay of an event that counts is DUPLICATE; a replay of a
     * rejected or flagged event repeats that verdict, so a lost response never hides a problem.
     */
    private static AttendanceSyncResult result(AttendanceEvent event, boolean replay) {
        return switch (event.getStatus()) {
            case REJECTED -> new AttendanceSyncResult(event.getClientEventId(), SyncResultStatus.REJECTED,
                    event.getCode(), event.getId());
            case NEEDS_REVIEW -> new AttendanceSyncResult(event.getClientEventId(), SyncResultStatus.NEEDS_REVIEW,
                    event.getCode(), event.getId());
            case ACCEPTED, VOIDED -> new AttendanceSyncResult(event.getClientEventId(),
                    replay ? SyncResultStatus.DUPLICATE : SyncResultStatus.ACCEPTED, null, event.getId());
        };
    }

    private AttendanceEvent newEvent(AttendanceEventInput input, EmployeeInfo employee, AttendancePolicy policy,
                                     AttendanceSyncRequest request, Instant receivedAt, long skewSeconds,
                                     boolean largeSkew) {
        LocationInput location = input.location();
        boolean carriesLocation = input.type() == AttendanceEventType.WORK_START
                || input.type() == AttendanceEventType.WORK_STOP;
        LocationStatus locationStatus = carriesLocation && location != null ? storedStatus(location) : null;
        Gate gate = gate(input, employee, policy, request.sentAt(), largeSkew, locationStatus);
        AttendanceEvent event = AttendanceEvent.fromDevice(employee.id(), input.clientEventId(), input.type(),
                input.occurredAt(), receivedAt, request.sentAt(), skewSeconds, largeSkew, input.timeZone(),
                request.deviceId(), gate.gate(), gate.code());
        if (locationStatus != null && location != null) {
            boolean captured = locationStatus == LocationStatus.CAPTURED;
            event.setLocation(locationStatus, captured ? location.latitude() : null,
                    captured ? location.longitude() : null, captured ? location.accuracyMeters() : null,
                    captured ? location.address() : null);
        }
        if (input.type() == AttendanceEventType.WORK_START) {
            event.setJobSiteId(input.jobSiteId());
        }
        if (input.type() == AttendanceEventType.VOID) {
            event.setVoidsClientEventId(input.voidsClientEventId());
        }
        return event;
    }

    /** CAPTURED needs both coordinates; without them the location counts as unavailable. */
    private static LocationStatus storedStatus(LocationInput location) {
        if (location.status() == LocationStatus.CAPTURED
                && (location.latitude() == null || location.longitude() == null)) {
            return LocationStatus.UNAVAILABLE;
        }
        return location.status();
    }

    private record Gate(EventGate gate, @Nullable ErrorCode code) {
    }

    /** The verdict that does not depend on other events. */
    private Gate gate(AttendanceEventInput input, EmployeeInfo employee, AttendancePolicy policy, Instant sentAt,
                      boolean largeSkew, @Nullable LocationStatus locationStatus) {
        if (!validZone(input.timeZone()) || input.occurredAt().isAfter(sentAt)
                || (input.type() == AttendanceEventType.VOID && input.voidsClientEventId() == null)) {
            return new Gate(EventGate.REJECT, ErrorCode.VALIDATION_FAILED);
        }
        if (input.type() == AttendanceEventType.WORK_START && input.jobSiteId() != null) {
            LocalDate day = LocalDate.ofInstant(input.occurredAt(), employee.timeZone());
            if (!assignments.isAssigned(employee.id(), input.jobSiteId(), day)) {
                return new Gate(EventGate.REVIEW, ErrorCode.ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE);
            }
        }
        boolean startOrStop = input.type() == AttendanceEventType.WORK_START
                || input.type() == AttendanceEventType.WORK_STOP;
        if (startOrStop && policy.locationRequiredToStart() && locationStatus != LocationStatus.CAPTURED) {
            return new Gate(EventGate.REVIEW, null);
        }
        if (largeSkew) {
            return new Gate(EventGate.REVIEW, null);
        }
        return new Gate(EventGate.ACCEPT, null);
    }

    private static boolean validZone(String zoneId) {
        try {
            ZoneId.of(zoneId);
            return true;
        } catch (DateTimeException ex) {
            return false;
        }
    }
}
