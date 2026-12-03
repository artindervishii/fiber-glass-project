package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** The pending second step of a dashboard sign-in whose password was right. The token is stored hashed. */
@Entity
@Table(name = "mfa_challenges")
class MfaChallenge {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "token_hash", nullable = false, length = 64)
    private String tokenHash;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "device_id", nullable = false, length = 100)
    private String deviceId;

    @Column(name = "device_name", length = 200)
    private @Nullable String deviceName;

    @Enumerated(EnumType.STRING)
    @Column(name = "client_type", nullable = false, length = 10)
    private ClientType clientType;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts;

    @Column(name = "completed_at")
    private @Nullable Instant completedAt;

    protected MfaChallenge() {
    }

    MfaChallenge(String tokenHash, UUID userId, String deviceId, @Nullable String deviceName, ClientType clientType,
                 Instant createdAt, Instant expiresAt) {
        this.tokenHash = tokenHash;
        this.userId = userId;
        this.deviceId = deviceId;
        this.deviceName = deviceName;
        this.clientType = clientType;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    /** Not completed, not expired and with attempts left. */
    boolean usable(Instant now, int maxAttempts) {
        return completedAt == null && expiresAt.isAfter(now) && failedAttempts < maxAttempts;
    }

    /** Counts a wrong code; returns the attempts left on this challenge. */
    int recordFailure(int maxAttempts) {
        failedAttempts++;
        return Math.max(0, maxAttempts - failedAttempts);
    }

    void complete(Instant now) {
        this.completedAt = now;
    }

    UUID getUserId() {
        return userId;
    }

    String getDeviceId() {
        return deviceId;
    }

    @Nullable String getDeviceName() {
        return deviceName;
    }

    ClientType getClientType() {
        return clientType;
    }
}
