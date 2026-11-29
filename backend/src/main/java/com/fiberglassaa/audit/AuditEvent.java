package com.fiberglassaa.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/** Append-only audit record. */
@Entity
@Table(name = "audit_events")
public class AuditEvent {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "actor_user_id")
    private @Nullable UUID actorUserId;

    @Column(nullable = false, length = 100)
    private String action;

    @Column(name = "entity_type", nullable = false, length = 60)
    private String entityType;

    @Column(name = "entity_id")
    private @Nullable UUID entityId;

    @Column(name = "subject_employee_id")
    private @Nullable UUID subjectEmployeeId;

    @Column(name = "request_id", length = 64)
    private @Nullable String requestId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private @Nullable String details;

    protected AuditEvent() {
    }

    AuditEvent(Instant occurredAt, @Nullable UUID actorUserId, String action, String entityType,
               @Nullable UUID entityId, @Nullable UUID subjectEmployeeId, @Nullable String requestId,
               @Nullable String details) {
        this.occurredAt = occurredAt;
        this.actorUserId = actorUserId;
        this.action = action;
        this.entityType = entityType;
        this.entityId = entityId;
        this.subjectEmployeeId = subjectEmployeeId;
        this.requestId = requestId;
        this.details = details;
    }

    public UUID getId() {
        return id;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public @Nullable UUID getActorUserId() {
        return actorUserId;
    }

    public String getAction() {
        return action;
    }

    public String getEntityType() {
        return entityType;
    }

    public @Nullable UUID getEntityId() {
        return entityId;
    }

    public @Nullable UUID getSubjectEmployeeId() {
        return subjectEmployeeId;
    }

    public @Nullable String getRequestId() {
        return requestId;
    }

    public @Nullable String getDetails() {
        return details;
    }
}
