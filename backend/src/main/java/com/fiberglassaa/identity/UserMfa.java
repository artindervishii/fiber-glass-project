package com.fiberglassaa.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** The authenticator of one account: a confirmed secret and/or one waiting for confirmation (both encrypted). */
@Entity
@Table(name = "user_mfa")
class UserMfa {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "secret_ciphertext")
    private @Nullable String secretCiphertext;

    @Column(name = "enabled_at")
    private @Nullable Instant enabledAt;

    @Column(name = "pending_ciphertext")
    private @Nullable String pendingCiphertext;

    @Column(name = "pending_created_at")
    private @Nullable Instant pendingCreatedAt;

    @Column(name = "last_used_step")
    private @Nullable Long lastUsedStep;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected UserMfa() {
    }

    UserMfa(UUID userId, Instant now) {
        this.userId = userId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void startSetup(String ciphertext, Instant now) {
        this.pendingCiphertext = ciphertext;
        this.pendingCreatedAt = now;
        this.updatedAt = now;
    }

    /** The pending secret becomes the active one; {@code step} was just used to confirm it. */
    void confirm(long step, Instant now) {
        this.secretCiphertext = pendingCiphertext;
        this.enabledAt = now;
        this.pendingCiphertext = null;
        this.pendingCreatedAt = null;
        this.lastUsedStep = step;
        this.updatedAt = now;
    }

    void useStep(long step, Instant now) {
        this.lastUsedStep = step;
        this.updatedAt = now;
    }

    boolean enabled() {
        return enabledAt != null;
    }

    UUID getUserId() {
        return userId;
    }

    @Nullable String getSecretCiphertext() {
        return secretCiphertext;
    }

    @Nullable Instant getEnabledAt() {
        return enabledAt;
    }

    @Nullable String getPendingCiphertext() {
        return pendingCiphertext;
    }

    long lastUsedStepOrMin() {
        return lastUsedStep == null ? Long.MIN_VALUE : lastUsedStep;
    }
}
