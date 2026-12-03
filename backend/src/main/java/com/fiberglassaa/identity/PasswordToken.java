package com.fiberglassaa.identity;

import com.fiberglassaa.identity.api.InvitationStatus;
import com.fiberglassaa.identity.api.PasswordTokenPurpose;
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

/** An emailed set-password link (reset or invitation). The token is stored as a SHA-256 hash only. */
@Entity
@Table(name = "password_tokens")
class PasswordToken {

    enum DeliveryStatus {
        PENDING,
        SENT,
        FAILED,
        /** Mail is not configured on the server: the link exists but no email left. */
        NOT_SENT
    }

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PasswordTokenPurpose purpose;

    @Column(name = "token_hash", nullable = false, length = 64)
    private String tokenHash;

    @Column(name = "sent_to", nullable = false, length = 320)
    private String sentTo;

    @Column(nullable = false, length = 5)
    private String language;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "used_at")
    private @Nullable Instant usedAt;

    @Column(name = "revoked_at")
    private @Nullable Instant revokedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_status", nullable = false, length = 20)
    private DeliveryStatus deliveryStatus;

    @Column(name = "delivery_updated_at")
    private @Nullable Instant deliveryUpdatedAt;

    @Column(name = "created_by_user_id")
    private @Nullable UUID createdByUserId;

    @Version
    private long version;

    protected PasswordToken() {
    }

    PasswordToken(UUID userId, PasswordTokenPurpose purpose, String tokenHash, String sentTo, String language,
                  Instant createdAt, Instant expiresAt, DeliveryStatus deliveryStatus,
                  @Nullable UUID createdByUserId) {
        this.userId = userId;
        this.purpose = purpose;
        this.tokenHash = tokenHash;
        this.sentTo = sentTo;
        this.language = language;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
        this.deliveryStatus = deliveryStatus;
        this.deliveryUpdatedAt = deliveryStatus == DeliveryStatus.PENDING ? null : createdAt;
        this.createdByUserId = createdByUserId;
    }

    /** Not used, not revoked and not expired. */
    boolean usable(Instant now) {
        return usedAt == null && revokedAt == null && expiresAt.isAfter(now);
    }

    void use(Instant now) {
        this.usedAt = now;
    }

    void revoke(Instant now) {
        this.revokedAt = now;
    }

    InvitationStatus invitationStatus(Instant now) {
        if (usedAt != null) {
            return InvitationStatus.ACCEPTED;
        }
        if (revokedAt != null) {
            return InvitationStatus.REVOKED;
        }
        return expiresAt.isAfter(now) ? InvitationStatus.PENDING : InvitationStatus.EXPIRED;
    }

    UUID getId() {
        return id;
    }

    UUID getUserId() {
        return userId;
    }

    PasswordTokenPurpose getPurpose() {
        return purpose;
    }

    String getSentTo() {
        return sentTo;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    Instant getExpiresAt() {
        return expiresAt;
    }

    @Nullable Instant getUsedAt() {
        return usedAt;
    }

    DeliveryStatus getDeliveryStatus() {
        return deliveryStatus;
    }
}
