package com.fiberglassaa.audit;

import com.fiberglassaa.audit.api.ActivityEntryResponse;
import com.fiberglassaa.audit.api.AuditEventResponse;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Reading the audit trail: the search and single entries (audit.read), and an employee's activity feed. */
@Service
public class AuditQueryService {

    private static final TypeReference<Map<String, Object>> DETAILS = new TypeReference<>() {
    };
    /** Entries about documents (uploads, views, refused views) may concern medical certificates. */
    private static final String DOCUMENT = "DOCUMENT";
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "occurredAt");

    private final AuditEventRepository events;
    private final EmployeeDirectory employees;
    private final AccessScope accessScope;
    private final JsonMapper jsonMapper;

    public AuditQueryService(AuditEventRepository events, EmployeeDirectory employees, AccessScope accessScope,
                             JsonMapper jsonMapper) {
        this.events = events;
        this.employees = employees;
        this.accessScope = accessScope;
        this.jsonMapper = jsonMapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEventResponse> search(@Nullable String entityType, @Nullable UUID entityId,
                                                   @Nullable UUID actorUserId, @Nullable UUID subjectEmployeeId,
                                                   @Nullable Instant from, @Nullable Instant to, Pageable pageable) {
        accessScope.require(GlobalPermission.AUDIT_READ);
        Page<AuditEvent> result = events.search(entityType, entityId, actorUserId, subjectEmployeeId, from, to,
                newestFirst(pageable));
        Names names = names(result.getContent());
        return PageResponse.of(result, event -> toResponse(event, names));
    }

    /** One entry with its actor, subject and details; NOT_FOUND when there is none. */
    @Transactional(readOnly = true)
    public AuditEventResponse get(UUID auditEventId) {
        accessScope.require(GlobalPermission.AUDIT_READ);
        AuditEvent event = events.findById(auditEventId)
                .orElseThrow(() -> ApiException.notFound("Audit entry not found."));
        return toResponse(event, names(List.of(event)));
    }

    /**
     * Audited changes and accesses about an employee, for anyone who may read the employee. Entries about their
     * documents only for callers who may open the employee's medical documents; details only with audit.read.
     */
    @Transactional(readOnly = true)
    public PageResponse<ActivityEntryResponse> activity(UUID employeeId, @Nullable Instant from, @Nullable Instant to,
                                                        Pageable pageable) {
        accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
        if (!employees.exists(employeeId)) {
            throw ApiException.notFound("Employee not found.");
        }
        String hidden = accessScope.can(ScopedPermission.DOCUMENTS_MEDICAL_READ, employeeId) ? null : DOCUMENT;
        boolean withDetails = accessScope.has(GlobalPermission.AUDIT_READ);
        Page<AuditEvent> result = events.findActivity(employeeId, hidden, from, to, newestFirst(pageable));
        Names names = names(result.getContent());
        return PageResponse.of(result, event -> new ActivityEntryResponse(event.getId(), event.getOccurredAt(),
                event.getAction(), event.getEntityType(), event.getEntityId(), event.getActorUserId(),
                names.actor(event), withDetails ? details(event) : null));
    }

    /** Sorted by occurredAt (the only sort allowed), newest first by default; same instant: newest ID first. */
    private static Pageable newestFirst(Pageable pageable) {
        Pageable sorted = Pagination.restrictSort(pageable, Set.of("occurredAt"), NEWEST_FIRST);
        return PageRequest.of(sorted.getPageNumber(), sorted.getPageSize(),
                sorted.getSort().and(Sort.by(Sort.Direction.DESC, "id")));
    }

    private AuditEventResponse toResponse(AuditEvent event, Names names) {
        UUID subject = event.getSubjectEmployeeId();
        return new AuditEventResponse(event.getId(), event.getOccurredAt(), event.getActorUserId(), names.actor(event),
                event.getAction(), event.getEntityType(), event.getEntityId(), subject,
                subject == null ? null : names.subjects().get(subject), event.getRequestId(), details(event));
    }

    private @Nullable Map<String, Object> details(AuditEvent event) {
        String details = event.getDetails();
        return details == null ? null : jsonMapper.readValue(details, DETAILS);
    }

    private Names names(List<AuditEvent> page) {
        Set<UUID> actors = new HashSet<>();
        Set<UUID> subjects = new HashSet<>();
        for (AuditEvent event : page) {
            if (event.getActorUserId() != null) {
                actors.add(event.getActorUserId());
            }
            if (event.getSubjectEmployeeId() != null) {
                subjects.add(event.getSubjectEmployeeId());
            }
        }
        return new Names(employees.actorNames(actors), employees.refs(subjects));
    }

    /** Actor names (employee name or account email) and subject references of a page. */
    private record Names(Map<UUID, String> actors, Map<UUID, EmployeeRef> subjects) {

        @Nullable String actor(AuditEvent event) {
            UUID actor = event.getActorUserId();
            return actor == null ? null : actors.get(actor);
        }
    }
}
