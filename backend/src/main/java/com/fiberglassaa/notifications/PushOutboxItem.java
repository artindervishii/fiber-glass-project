package com.fiberglassaa.notifications;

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

/** A push waiting to be sent to all devices of an employee. The text is already localised and generic. */
@Entity
@Table(name = "push_outbox")
public class PushOutboxItem {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "notification_id")
    private @Nullable UUID notificationId;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 300)
    private String body;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String data;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;

    @Column(nullable = false)
    private boolean silent;

    /** The Android channel; absent for the app's default one (or {@code quiet} when silent). */
    @Column(name = "channel_id", length = 40)
    private @Nullable String channelId;

    protected PushOutboxItem() {
    }

    PushOutboxItem(UUID employeeId, @Nullable UUID notificationId, String title, String body, String data,
                   boolean silent, Instant now) {
        this(employeeId, notificationId, title, body, data, silent, null, now);
    }

    PushOutboxItem(UUID employeeId, @Nullable UUID notificationId, String title, String body, String data,
                   boolean silent, @Nullable String channelId, Instant now) {
        this.silent = silent;
        this.channelId = channelId;
        this.employeeId = employeeId;
        this.notificationId = notificationId;
        this.title = title;
        this.body = body;
        this.data = data;
        this.createdAt = now;
        this.nextAttemptAt = now;
    }

    /** Records a failed attempt and schedules the next one. */
    void failed(Instant nextAttemptAt) {
        attempts++;
        this.nextAttemptAt = nextAttemptAt;
    }

    public @Nullable String getChannelId() {
        return channelId;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public @Nullable UUID getNotificationId() {
        return notificationId;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    /** Sent without sound. */
    public boolean isSilent() {
        return silent;
    }

    public String getData() {
        return data;
    }

    public int getAttempts() {
        return attempts;
    }
}
