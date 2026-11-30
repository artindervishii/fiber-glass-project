package com.fiberglassaa.audit;

import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.web.RequestIds;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes the audit trail. The actor comes from the security context, the request ID from the MDC.
 * {@code details} hold IDs and changed values only: never passwords, tokens, document content,
 * GPS coordinates or other personal data.
 */
@Service
public class AuditService {

    private final AuditEventRepository events;
    private final CurrentUserProvider currentUser;
    private final JsonMapper jsonMapper;
    private final Clock clock;

    public AuditService(AuditEventRepository events, CurrentUserProvider currentUser, JsonMapper jsonMapper,
                        Clock clock) {
        this.events = events;
        this.currentUser = currentUser;
        this.jsonMapper = jsonMapper;
        this.clock = clock;
    }

    /**
     * Records a change in the caller's transaction, so it is kept only if the change commits.
     *
     * @param action            e.g. {@code LEAVE_REQUEST_APPROVED}
     * @param entityType        e.g. {@code LEAVE_REQUEST}
     * @param subjectEmployeeId the employee the record is about, if any
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public void record(String action, String entityType, @Nullable UUID entityId, @Nullable UUID subjectEmployeeId,
                       Map<String, ?> details) {
        save(action, entityType, entityId, subjectEmployeeId, details);
    }

    /** Records an access to sensitive data (e.g. opening a medical document) in its own transaction. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordAccess(String action, String entityType, @Nullable UUID entityId,
                             @Nullable UUID subjectEmployeeId, Map<String, ?> details) {
        save(action, entityType, entityId, subjectEmployeeId, details);
    }

    private void save(String action, String entityType, @Nullable UUID entityId, @Nullable UUID subjectEmployeeId,
                      Map<String, ?> details) {
        UUID actor = currentUser.find().map(CurrentUser::userId).orElse(null);
        String json = details.isEmpty() ? null : jsonMapper.writeValueAsString(details);
        events.save(new AuditEvent(clock.instant(), actor, action, entityType, entityId, subjectEmployeeId,
                RequestIds.currentOrNull(), json));
    }
}
