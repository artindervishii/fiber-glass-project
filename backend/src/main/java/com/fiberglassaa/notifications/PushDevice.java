package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.DevicePlatform;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/**
 * A device that may receive the pushes of the user who registered it last. No token while the user hasn't
 * allowed notifications: the registration exists but receives nothing.
 */
@Entity
@Table(name = "push_devices")
public class PushDevice {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "device_id", nullable = false, unique = true, length = 100)
    private String deviceId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private DevicePlatform platform;

    @Column(name = "push_token")
    private @Nullable String pushToken;

    @Column(name = "app_version", nullable = false, length = 30)
    private String appVersion;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected PushDevice() {
    }

    PushDevice(UUID userId, UUID employeeId, String deviceId, Instant now) {
        this.userId = userId;
        this.employeeId = employeeId;
        this.deviceId = deviceId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** Updates the registration; a different user takes the device over. */
    void update(UUID userId, UUID employeeId, DevicePlatform platform, @Nullable String pushToken, String appVersion,
                Instant now) {
        this.userId = userId;
        this.employeeId = employeeId;
        this.platform = platform;
        this.pushToken = pushToken;
        this.appVersion = appVersion;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public String getDeviceId() {
        return deviceId;
    }

    public DevicePlatform getPlatform() {
        return platform;
    }

    public @Nullable String getPushToken() {
        return pushToken;
    }
}
