package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.LocationResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read access to recorded sessions for other modules (timesheet, corrections, site reports). No permission checks:
 * callers check access with {@code AccessScope} first. Locations are returned only through
 * {@link #locations(Collection)}, for callers that may show them.
 */
@Service
@Transactional(readOnly = true)
public class AttendanceRecords {

    private final WorkSessionRepository sessions;
    private final AttendanceEventRepository events;

    AttendanceRecords(WorkSessionRepository sessions, AttendanceEventRepository events) {
        this.sessions = sessions;
        this.events = events;
    }

    /** Sessions whose work day is in the range, oldest first. */
    public List<SessionView> sessions(UUID employeeId, LocalDate from, LocalDate to) {
        return sessions.findByEmployeeIdAndWorkDateBetweenOrderByStartedAt(employeeId, from, to).stream()
                .map(WorkSession::toView)
                .toList();
    }

    /** Sessions of many employees, grouped by employee (employees without sessions are left out). */
    public Map<UUID, List<SessionView>> sessionsOf(Collection<UUID> employeeIds, LocalDate from, LocalDate to) {
        Map<UUID, List<SessionView>> result = new LinkedHashMap<>();
        if (employeeIds.isEmpty()) {
            return result;
        }
        for (WorkSession session : sessions.findByEmployeeIdInAndWorkDateBetweenOrderByStartedAt(Set.copyOf(employeeIds),
                from, to)) {
            result.computeIfAbsent(session.getEmployeeId(), id -> new java.util.ArrayList<>()).add(session.toView());
        }
        return result;
    }

    public Optional<SessionView> session(UUID employeeId, UUID sessionId) {
        return sessions.findByIdAndEmployeeId(sessionId, employeeId).map(WorkSession::toView);
    }

    public Optional<SessionView> openSession(UUID employeeId) {
        return sessions.findByEmployeeIdAndEndKind(employeeId, SessionEndKind.OPEN).map(WorkSession::toView);
    }

    /** Open sessions of many employees, by employee. */
    public Map<UUID, SessionView> openSessionsOf(Collection<UUID> employeeIds) {
        Map<UUID, SessionView> result = new HashMap<>();
        if (!employeeIds.isEmpty()) {
            sessions.findByEmployeeIdInAndEndKind(Set.copyOf(employeeIds), SessionEndKind.OPEN)
                    .forEach(session -> result.put(session.getEmployeeId(), session.toView()));
        }
        return result;
    }

    /** Sessions without a clock-out (stopped by the system or still open past their day), oldest first. */
    public List<SessionView> missingClockOuts(Collection<UUID> employeeIds) {
        if (employeeIds.isEmpty()) {
            return List.of();
        }
        return sessions.findMissingClockOuts(Set.copyOf(employeeIds)).stream().map(WorkSession::toView).toList();
    }

    /** Events of the given employees that wait for a supervisor's review (NEEDS_REVIEW). Reads no event data. */
    public long countEventsNeedingReview(Collection<UUID> employeeIds) {
        if (employeeIds.isEmpty()) {
            return 0;
        }
        return events.countByStatusAndEmployeeIdIn(AttendanceEventStatus.NEEDS_REVIEW, Set.copyOf(employeeIds));
    }

    /** Clock-out times of the given employees at the job site on the work day. */
    public List<Instant> clockOuts(Collection<UUID> employeeIds, UUID jobSiteId, LocalDate workDate) {
        if (employeeIds.isEmpty()) {
            return List.of();
        }
        return sessions.findClockOuts(Set.copyOf(employeeIds), jobSiteId, workDate);
    }

    /** Job site of the employee's most recent session that had one. */
    public Optional<UUID> lastUsedJobSite(UUID employeeId) {
        return sessions.findFirstByEmployeeIdAndJobSiteIdIsNotNullOrderByStartedAtDesc(employeeId)
                .map(session -> session.toView().jobSiteId());
    }

    /**
     * One employee's attendance at a job site on a work day.
     *
     * @param lastEndAt     the latest clock-out; absent while a session is open or when no clock-out was recorded
     * @param workedMinutes worked time of the sessions there as of now (a missing clock-out counts nothing)
     * @param working       a session there is still open
     */
    public record JobSiteCrewMember(UUID employeeId, Instant firstStartAt, @Nullable Instant lastEndAt,
                                    int workedMinutes, boolean working) {
    }

    /** Number of employees with sessions at a job site on a work day. */
    public record JobSiteDayCrew(UUID jobSiteId, LocalDate date, int crewCount) {
    }

    /**
     * Employees with sessions at the job site whose work day (in their time zone) is the date, in order of their
     * first start. Reads no locations.
     */
    public List<JobSiteCrewMember> crewAt(UUID jobSiteId, LocalDate workDate, Instant asOf) {
        Map<UUID, List<SessionView>> byEmployee = new LinkedHashMap<>();
        for (WorkSession session : sessions.findByJobSiteIdAndWorkDateOrderByStartedAt(jobSiteId, workDate)) {
            byEmployee.computeIfAbsent(session.getEmployeeId(), id -> new ArrayList<>())
                    .add(session.toView());
        }
        List<JobSiteCrewMember> crew = new ArrayList<>(byEmployee.size());
        byEmployee.forEach((employeeId, views) -> {
            boolean working = views.stream().anyMatch(SessionView::open);
            Instant lastEnd = working ? null : views.stream().map(SessionView::clockOutAt)
                    .filter(Objects::nonNull).max(Instant::compareTo).orElse(null);
            long worked = views.stream().mapToLong(view -> SessionMath.workedSeconds(view, asOf)).sum();
            crew.add(new JobSiteCrewMember(employeeId, views.getFirst().startedAt(), lastEnd,
                    SessionMath.minutes(worked), working));
        });
        return crew;
    }

    /** Job sites and days in the range on which someone worked there, with the number of employees. */
    public List<JobSiteDayCrew> crewCounts(LocalDate from, LocalDate to) {
        return sessions.countCrews(from, to).stream()
                .map(row -> new JobSiteDayCrew((UUID) row[0], (LocalDate) row[1], ((Number) row[2]).intValue()))
                .toList();
    }

    /**
     * A recorded start or stop as the server took it: when it happened on the device ({@code occurredAt}, before any
     * correction) and arrived; {@code location} only when a location status was saved.
     */
    public record RecordedPoint(UUID eventId, Instant occurredAt, Instant receivedAt, AttendanceEventStatus status,
                                @Nullable LocationResponse location) {
    }

    /**
     * The given start/stop events with their status, arrival time and location. Contains coordinates: only for
     * callers allowed to read the employees' attendance.
     */
    public Map<UUID, RecordedPoint> recordedPoints(Collection<UUID> eventIds) {
        Map<UUID, RecordedPoint> result = new HashMap<>();
        if (eventIds.isEmpty()) {
            return result;
        }
        for (AttendanceEvent event : events.findAllByIdIn(Set.copyOf(eventIds))) {
            result.put(event.getId(), new RecordedPoint(event.getId(), event.getOccurredAt(), event.getReceivedAt(),
                    event.getStatus(), event.getLocationStatus() == null ? null : AttendanceMapper.location(event)));
        }
        return result;
    }

    /**
     * Locations saved with the given start/stop events. Contains coordinates: only for the owner and for
     * callers allowed to read the employee's attendance.
     */
    public Map<UUID, LocationResponse> locations(Collection<UUID> eventIds) {
        Map<UUID, LocationResponse> result = new HashMap<>();
        if (eventIds.isEmpty()) {
            return result;
        }
        for (AttendanceEvent event : events.findAllByIdIn(Set.copyOf(eventIds))) {
            if (event.getLocationStatus() != null) {
                result.put(event.getId(), AttendanceMapper.location(event));
            }
        }
        return result;
    }
}
