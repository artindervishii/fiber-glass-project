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

/** Stored refresh token (SHA-256 hash only). One family = one login on one device. */
@Entity
@Table(name = "refresh_tokens")
public class RefreshToken {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(name = "family_id", nullable = false)
    private UUID familyId;

    @Column(name = "device_id", nullable = false, length = 100)
    private String deviceId;

    @Column(name = "device_name", length = 200)
    private @Nullable String deviceName;

    @Column(name = "issued_at", nullable = false)
    private Instant issuedAt;

    /** When the sign-in that started this family happened; every rotated token keeps it. */
    @Column(name = "session_started_at", nullable = false)
    private Instant sessionStartedAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "revoked_at")
    private @Nullable Instant revokedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "revoked_reason", length = 30)
    private @Nullable RevocationReason revokedReason;

    @Column(name = "replaced_by_id")
    private @Nullable UUID replacedById;

    @Enumerated(EnumType.STRING)
    @Column(name = "client_type", nullable = false, length = 10)
    private ClientType clientType;

    protected RefreshToken() {
    }

    RefreshToken(UUID userId, String tokenHash, UUID familyId, String deviceId, @Nullable String deviceName,
                 ClientType clientType, Instant sessionStartedAt, Instant issuedAt, Instant expiresAt) {
        this.clientType = clientType;
        this.userId = userId;
        this.tokenHash = tokenHash;
        this.familyId = familyId;
        this.deviceId = deviceId;
        this.deviceName = deviceName;
        this.sessionStartedAt = sessionStartedAt;
        this.issuedAt = issuedAt;
        this.expiresAt = expiresAt;
    }

    void rotateTo(UUID successorId, Instant now) {
        this.revokedAt = now;
        this.revokedReason = RevocationReason.ROTATED;
        this.replacedById = successorId;
    }

    /** After a retried rotation: point this (already rotated) token at the newest pair of its family. */
    void repointTo(UUID successorId) {
        this.replacedById = successorId;
    }

    boolean isActive(Instant now) {
        return revokedAt == null && expiresAt.isAfter(now);
    }

    UUID getId() {
        return id;
    }

    UUID getUserId() {
        return userId;
    }

    UUID getFamilyId() {
        return familyId;
    }

    String getDeviceId() {
        return deviceId;
    }

    @Nullable String getDeviceName() {
        return deviceName;
    }

    Instant getIssuedAt() {
        return issuedAt;
    }

    Instant getSessionStartedAt() {
        return sessionStartedAt;
    }

    Instant getExpiresAt() {
        return expiresAt;
    }

    @Nullable Instant getRevokedAt() {
        return revokedAt;
    }

    @Nullable RevocationReason getRevokedReason() {
        return revokedReason;
    }

    @Nullable UUID getReplacedById() {
        return replacedById;
    }

    ClientType getClientType() {
        return clientType;
    }
}
