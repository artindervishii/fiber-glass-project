package com.fiberglassaa.audit;

import com.fiberglassaa.audit.api.AuditEventResponse;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import java.time.Instant;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Searching the audit trail (audit.read). */
@Service
public class AuditQueryService {

    private static final TypeReference<Map<String, Object>> DETAILS = new TypeReference<>() {
    };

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
                Pagination.restrictSort(pageable, Set.of("occurredAt"), Sort.by(Sort.Direction.DESC, "occurredAt")));
        Set<UUID> actors = new HashSet<>();
        Set<UUID> subjects = new HashSet<>();
        result.forEach(event -> {
            if (event.getActorUserId() != null) {
                actors.add(event.getActorUserId());
            }
            if (event.getSubjectEmployeeId() != null) {
                subjects.add(event.getSubjectEmployeeId());
            }
        });
        Map<UUID, String> names = employees.displayNamesByUserIds(actors);
        Map<UUID, EmployeeRef> subjectRefs = employees.refs(subjects);
        return PageResponse.of(result, event -> new AuditEventResponse(event.getId(), event.getOccurredAt(),
                event.getActorUserId(), event.getActorUserId() == null ? null : names.get(event.getActorUserId()),
                event.getAction(), event.getEntityType(), event.getEntityId(), event.getSubjectEmployeeId(),
                event.getSubjectEmployeeId() == null ? null : subjectRefs.get(event.getSubjectEmployeeId()),
                event.getRequestId(), event.getDetails() == null ? null : jsonMapper.readValue(event.getDetails(), DETAILS)));
    }
}
