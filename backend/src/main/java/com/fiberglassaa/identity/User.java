package com.fiberglassaa.identity;

import com.fiberglassaa.identity.api.AccountStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** Login account. Employees log in with their employee number or this email. */
@Entity
@Table(name = "users")
public class User {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(length = 254)
    private @Nullable String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AccountStatus status;

    @Column(name = "failed_login_attempts", nullable = false)
    private int failedLoginAttempts;

    @Column(name = "locked_until")
    private @Nullable Instant lockedUntil;

    @Column(name = "must_change_password", nullable = false)
    private boolean mustChangePassword;

    @Enumerated(EnumType.STRING)
    @Column(name = "password_state", nullable = false, length = 20)
    private PasswordState passwordState;

    @Column(name = "temporary_password_expires_at")
    private @Nullable Instant temporaryPasswordExpiresAt;

    @Column(name = "password_changed_at")
    private @Nullable Instant passwordChangedAt;

    @Column(name = "last_login_at")
    private @Nullable Instant lastLoginAt;

    @ManyToMany
    @JoinTable(name = "user_roles",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "role_id"))
    private Set<Role> roles = new HashSet<>();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected User() {
    }

    /** A new account that waits for its activation link (password {@link PasswordState#UNSET}). */
    public static User awaitingActivation(@Nullable String email, String unknownPasswordHash, Instant now) {
        User user = new User(email, unknownPasswordHash, now);
        user.applyPassword(unknownPasswordHash, PasswordState.UNSET, null);
        return user;
    }

    /** A new account with a temporary password that must be changed at the first sign-in. */
    public static User withTemporaryPassword(@Nullable String email, String passwordHash, Instant expiresAt,
                                             Instant now) {
        User user = new User(email, passwordHash, now);
        user.applyPassword(passwordHash, PasswordState.TEMPORARY, expiresAt);
        return user;
    }

    private User(@Nullable String email, String passwordHash, Instant now) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.status = AccountStatus.ACTIVE;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** A password the person chose: lifts a forced change and a temporary lock. */
    public void setOwnPassword(String newHash, Instant now) {
        applyPassword(newHash, PasswordState.SET, null);
        this.passwordChangedAt = now;
        unlock(now);
    }

    /** A password an administrator issued: it must be changed at the next sign-in and works until expiresAt. */
    public void setTemporaryPassword(String newHash, Instant expiresAt, Instant now) {
        applyPassword(newHash, PasswordState.TEMPORARY, expiresAt);
        this.passwordChangedAt = now;
        unlock(now);
    }

    /** Replaces the password with a value nobody knows; only an activation link opens the account then. */
    public void clearPassword(String unknownPasswordHash, Instant now) {
        applyPassword(unknownPasswordHash, PasswordState.UNSET, null);
        this.updatedAt = now;
    }

    /** True for a temporary password whose time is up. */
    public boolean temporaryPasswordExpired(Instant now) {
        return passwordState == PasswordState.TEMPORARY && temporaryPasswordExpiresAt != null
                && !temporaryPasswordExpiresAt.isAfter(now);
    }

    private void applyPassword(String hash, PasswordState state, @Nullable Instant temporaryExpiry) {
        this.passwordHash = hash;
        this.passwordState = state;
        this.mustChangePassword = state == PasswordState.TEMPORARY;
        this.temporaryPasswordExpiresAt = state == PasswordState.TEMPORARY ? temporaryExpiry : null;
    }

    private void unlock(Instant now) {
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
        this.updatedAt = now;
    }

    public void recordSuccessfulLogin(Instant now) {
        this.lastLoginAt = now;
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
        this.updatedAt = now;
    }

    public void recordFailedLogin(int failures, @Nullable Instant lockedUntil, Instant now) {
        this.failedLoginAttempts = failures;
        this.lockedUntil = lockedUntil;
        this.updatedAt = now;
    }

    public void changeEmail(@Nullable String email, Instant now) {
        this.email = email;
        this.updatedAt = now;
    }

    public void disable(Instant now) {
        this.status = AccountStatus.DISABLED;
        this.updatedAt = now;
    }

    public void enable(Instant now) {
        this.status = AccountStatus.ACTIVE;
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
        this.updatedAt = now;
    }

    public void replaceRoles(Collection<Role> newRoles, Instant now) {
        roles.clear();
        roles.addAll(newRoles);
        this.updatedAt = now;
    }

    public boolean isLockedAt(Instant now) {
        return lockedUntil != null && lockedUntil.isAfter(now);
    }

    public UUID getId() {
        return id;
    }

    public @Nullable String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public AccountStatus getStatus() {
        return status;
    }

    public int getFailedLoginAttempts() {
        return failedLoginAttempts;
    }

    public @Nullable Instant getLockedUntil() {
        return lockedUntil;
    }

    public boolean isMustChangePassword() {
        return mustChangePassword;
    }

    public PasswordState getPasswordState() {
        return passwordState;
    }

    public @Nullable Instant getTemporaryPasswordExpiresAt() {
        return temporaryPasswordExpiresAt;
    }

    public @Nullable Instant getPasswordChangedAt() {
        return passwordChangedAt;
    }

    public @Nullable Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public Set<Role> getRoles() {
        return roles;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getVersion() {
        return version;
    }
}
