package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventResponse;
import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.attendance.api.ResolutionDecision;
import com.fiberglassaa.attendance.api.ResolveAttendanceEventRequest;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.events.AttendanceDaysChanged;
import com.fiberglassaa.common.events.AttendanceEventResolved;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Stored events for supervisors and HR: the review list and the decision on flagged events. */
@Service
public class AttendanceEventService {

    private static final UUID NO_ID = new UUID(0, 0);
    private static final Set<String> SORTABLE = Set.of("occurredAt", "receivedAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "occurredAt");

    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final AssignmentDirectory assignments;
    private final AttendanceEventRepository events;
    private final AttendanceLocks locks;
    private final AttendanceProjection projection;
    private final AuditService audit;
    private final ApplicationEventPublisher publisher;
    private final Clock clock;

    AttendanceEventService(AccessScope accessScope, CurrentUserProvider currentUser, EmployeeDirectory employees,
                           CompanySettingsService settings, AssignmentDirectory assignments,
                           AttendanceEventRepository events, AttendanceLocks locks, AttendanceProjection projection,
                           AuditService audit, ApplicationEventPublisher publisher, Clock clock) {
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.employees = employees;
        this.settings = settings;
        this.assignments = assignments;
        this.events = events;
        this.locks = locks;
        this.projection = projection;
        this.audit = audit;
        this.publisher = publisher;
        this.clock = clock;
    }

    /** Events of the employees the caller may read (attendance.read.*), newest first. Includes locations. */
    @Transactional(readOnly = true)
    public PageResponse<AttendanceEventResponse> list(@Nullable AttendanceEventStatus status, @Nullable UUID employeeId,
                                                      Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        if (employeeId != null) {
            accessScope.require(ScopedPermission.ATTENDANCE_READ, employeeId);
        }
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.ATTENDANCE_READ);
        if (filter.isEmpty()) {
            return PageResponse.of(Page.<AttendanceEventResponse>empty(page));
        }
        Set<UUID> allowed = new HashSet<>(filter.employeeIds());
        allowed.add(NO_ID);
        Page<AttendanceEvent> result = events.search(filter.all(), allowed, employeeId, status, page);
        UUID caller = currentUser.current().employeeId();
        boolean othersShown = result.getContent().stream().anyMatch(e -> !e.getEmployeeId().equals(caller));
        if (othersShown) {
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("events", result.getNumberOfElements());
            if (employeeId != null) {
                details.put("employeeId", employeeId.toString());
            }
            if (status != null) {
                details.put("status", status.name());
            }
            audit.recordAccess("ATTENDANCE_EVENTS_VIEWED", "ATTENDANCE_EVENT", null, employeeId, details);
        }
        return PageResponse.of(new PageImpl<>(toResponses(result.getContent()), page,
                result.getTotalElements()));
    }

    /**
     * One event, as in the list, for links to it. Needs attendance.read for the team or all employees (FORBIDDEN
     * otherwise); an event of an employee outside that scope is NOT_FOUND, like one that does not exist. Viewing
     * someone else's event is audited as the list is.
     */
    @Transactional(readOnly = true)
    public AttendanceEventResponse get(UUID eventId) {
        if (accessScope.scopeOf(ScopedPermission.ATTENDANCE_READ).orElse(Scope.SELF) == Scope.SELF) {
            throw ApiException.forbidden();
        }
        AttendanceEvent event = events.findById(eventId)
                .filter(found -> accessScope.can(ScopedPermission.ATTENDANCE_READ, found.getEmployeeId()))
                .orElseThrow(() -> ApiException.notFound("Attendance event not found."));
        if (!event.getEmployeeId().equals(currentUser.current().employeeId())) {
            audit.recordAccess("ATTENDANCE_EVENTS_VIEWED", "ATTENDANCE_EVENT", event.getId(), event.getEmployeeId(),
                    Map.of("events", 1));
        }
        return toResponses(List.of(event)).getFirst();
    }

    /**
     * Accepts (optionally at a corrected time) or rejects an event that needs review, then recomputes the
     * affected day. A system stop can only be accepted: fixing the end time is what it is waiting for.
     */
    @Transactional
    public AttendanceEventResponse resolve(UUID eventId, ResolveAttendanceEventRequest request) {
        AttendanceEvent event = events.findById(eventId)
                .orElseThrow(() -> ApiException.notFound("Attendance event not found."));
        accessScope.require(ScopedPermission.ATTENDANCE_RESOLVE, event.getEmployeeId());
        EmployeeInfo employee = employees.get(event.getEmployeeId());
        locks.lock(employee.id());
        if (event.getStatus() != AttendanceEventStatus.NEEDS_REVIEW) {
            throw new ApiException(ErrorCode.CONFLICT, "Only events that need review can be resolved.");
        }
        Instant correctedAt = request.correctedOccurredAt();
        Instant now = clock.instant();
        if (request.decision() == ResolutionDecision.REJECT) {
            if (correctedAt != null) {
                throw ApiException.invalidField("correctedOccurredAt", FieldErrorCode.NOT_ALLOWED);
            }
            if (event.getSource() == EventSource.SYSTEM) {
                throw ApiException.invalidField("decision", FieldErrorCode.NOT_ALLOWED);
            }
        }
        if (correctedAt != null && correctedAt.isAfter(now)) {
            throw ApiException.invalidField("correctedOccurredAt", FieldErrorCode.TOO_LARGE);
        }
        Instant before = event.getEffectiveAt();
        LocalDate dayBefore = event.getWorkDate();
        event.resolve(request.decision(), correctedAt, request.note(), accessScope.currentUserId(), now);
        projection.recompute(employee.id(), employee.timeZone(), settings.attendancePolicy(),
                Objects.requireNonNull(AttendanceProjection.earliest(before, correctedAt)));
        Set<LocalDate> changedDays = new HashSet<>();
        if (dayBefore != null) {
            changedDays.add(dayBefore);
        }
        if (event.getWorkDate() != null) {
            changedDays.add(event.getWorkDate());
        }
        if (!changedDays.isEmpty()) {
            publisher.publishEvent(new AttendanceDaysChanged(employee.id(), changedDays));
        }

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("decision", request.decision().name());
        details.put("type", event.getType().name());
        details.put("occurredAtBefore", before.toString());
        if (correctedAt != null) {
            details.put("occurredAtAfter", correctedAt.toString());
        }
        details.put("statusAfter", event.getStatus().name());
        audit.record("ATTENDANCE_EVENT_RESOLVED", "ATTENDANCE_EVENT", event.getId(), employee.id(), details);
        publisher.publishEvent(new AttendanceEventResolved(event.getId(), employee.id(), event.getWorkDate(),
                event.getType() == AttendanceEventType.WORK_STOP && request.decision() == ResolutionDecision.ACCEPT,
                events.countByStatusAndEmployeeIdIn(AttendanceEventStatus.NEEDS_REVIEW, List.of(employee.id()))));
        return toResponses(List.of(event)).getFirst();
    }

    private List<AttendanceEventResponse> toResponses(List<AttendanceEvent> page) {
        Set<UUID> employeeIds = new HashSet<>();
        Set<UUID> jobSiteIds = new HashSet<>();
        Set<UUID> userIds = new HashSet<>();
        for (AttendanceEvent event : page) {
            employeeIds.add(event.getEmployeeId());
            if (event.getJobSiteId() != null) {
                jobSiteIds.add(event.getJobSiteId());
            }
            if (event.getResolvedByUserId() != null) {
                userIds.add(event.getResolvedByUserId());
            }
        }
        Map<UUID, EmployeeRef> refs = employees.refs(employeeIds);
        Map<UUID, JobSiteRef> jobSites = assignments.jobSiteRefs(jobSiteIds);
        Map<UUID, String> names = employees.displayNamesByUserIds(userIds);
        return page.stream()
                .map(event -> AttendanceMapper.event(event, refs.get(event.getEmployeeId()), jobSites, names))
                .toList();
    }
}
