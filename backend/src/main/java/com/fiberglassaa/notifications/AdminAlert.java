package com.fiberglassaa.notifications;

import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.notifications.api.AlertCategory;
import com.fiberglassaa.notifications.api.AlertTargetType;
import com.fiberglassaa.notifications.api.AlertType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/**
 * A dashboard alert about one employee's matter. Readers see it when they hold {@code permission} in a scope that
 * covers the employee (and are not the employee). A personal alert (no employee, no permission) is seen by its
 * recipient only. A compliance alert names a global permission ({@code globalPermission}, e.g. qualifications.manage)
 * whose holders see it, with or without an employee (never their own). Rows are written by {@link AdminAlerts} only.
 */
@Entity
@Table(name = "admin_alerts")
public class AdminAlert {

    @Id
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private AlertType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AlertCategory category;

    @Enumerated(EnumType.STRING)
    @Column(length = 60)
    private @Nullable ScopedPermission permission;

    @Enumerated(EnumType.STRING)
    @Column(name = "global_permission", length = 60)
    private @Nullable GlobalPermission globalPermission;

    @Column(name = "employee_id")
    private @Nullable UUID employeeId;

    @Column(name = "recipient_user_id")
    private @Nullable UUID recipientUserId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String params;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_type", nullable = false, length = 30)
    private AlertTargetType targetType;

    @Column(name = "target_id")
    private @Nullable UUID targetId;

    @Column(name = "target_date")
    private @Nullable LocalDate targetDate;

    @Column(name = "source_key", nullable = false, length = 100)
    private String sourceKey;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "resolved_at")
    private @Nullable Instant resolvedAt;

    protected AdminAlert() {
    }

    public UUID getId() {
        return id;
    }

    public AlertType getType() {
        return type;
    }

    public AlertCategory getCategory() {
        return category;
    }

    public @Nullable UUID getEmployeeId() {
        return employeeId;
    }

    public String getParams() {
        return params;
    }

    public AlertTargetType getTargetType() {
        return targetType;
    }

    public @Nullable UUID getTargetId() {
        return targetId;
    }

    public @Nullable LocalDate getTargetDate() {
        return targetDate;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public @Nullable Instant getResolvedAt() {
        return resolvedAt;
    }
}
