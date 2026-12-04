package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.NotificationType;
import com.fiberglassaa.notifications.api.TargetScreen;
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
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/** An in-app notification of one employee. {@code params} is a JSON object of strings. */
@Entity
@Table(name = "notifications")
public class Notification {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private NotificationType type;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String params;

    @Column(length = 120)
    private @Nullable String title;

    @Column(length = 2000)
    private @Nullable String body;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_screen", nullable = false, length = 30)
    private TargetScreen targetScreen;

    @Column(name = "target_id")
    private @Nullable UUID targetId;

    @Column(name = "target_date")
    private @Nullable LocalDate targetDate;

    @Column(name = "source_key", length = 100)
    private @Nullable String sourceKey;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private @Nullable Instant readAt;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private @Nullable AnnouncementPriority priority;

    @Column(name = "pinned_until")
    private @Nullable Instant pinnedUntil;

    protected Notification() {
    }

    Notification(UUID employeeId, NotificationType type, String params, @Nullable String title, @Nullable String body,
                 TargetScreen targetScreen, @Nullable UUID targetId, @Nullable LocalDate targetDate,
                 @Nullable String sourceKey, @Nullable AnnouncementPriority priority, @Nullable Instant pinnedUntil,
                 Instant createdAt) {
        this.priority = priority;
        this.pinnedUntil = pinnedUntil;
        this.employeeId = employeeId;
        this.type = type;
        this.params = params;
        this.title = title;
        this.body = body;
        this.targetScreen = targetScreen;
        this.targetId = targetId;
        this.targetDate = targetDate;
        this.sourceKey = sourceKey;
        this.createdAt = createdAt;
    }

    void markRead(Instant now) {
        if (readAt == null) {
            readAt = now;
        }
    }

    void markUnread() {
        readAt = null;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public NotificationType getType() {
        return type;
    }

    public String getParams() {
        return params;
    }

    public @Nullable String getTitle() {
        return title;
    }

    public @Nullable String getBody() {
        return body;
    }

    public TargetScreen getTargetScreen() {
        return targetScreen;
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

    /** Announcements only. */
    public @Nullable AnnouncementPriority getPriority() {
        return priority;
    }

    /** IMPORTANT announcements only: until then the app keeps them at the top of its list. */
    public @Nullable Instant getPinnedUntil() {
        return pinnedUntil;
    }

    public @Nullable Instant getReadAt() {
        return readAt;
    }
}
