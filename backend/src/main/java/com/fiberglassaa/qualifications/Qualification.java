package com.fiberglassaa.qualifications;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** One qualification or certificate of an employee. Its status is derived, never stored. */
@Entity
@Table(name = "qualifications")
class Qualification {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Version
    private long version;

    @Column(name = "employee_id", nullable = false, updatable = false)
    private UUID employeeId;

    @Column(name = "type_id", nullable = false)
    private UUID typeId;

    @Column(name = "issued_on", nullable = false)
    private LocalDate issuedOn;

    @Column(name = "expires_on")
    private @Nullable LocalDate expiresOn;

    @Column(name = "certificate_number", length = 80)
    private @Nullable String certificateNumber;

    @Column(length = 120)
    private @Nullable String issuer;

    @Column(length = 1000)
    private @Nullable String notes;

    @Column(name = "document_id")
    private @Nullable UUID documentId;

    @Column(name = "expiring_notified_at")
    private @Nullable Instant expiringNotifiedAt;

    @Column(name = "expired_notified_at")
    private @Nullable Instant expiredNotifiedAt;

    @Column(name = "created_by_user_id", nullable = false, updatable = false)
    private UUID createdByUserId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Qualification() {
    }

    Qualification(UUID employeeId, Details details, UUID createdByUserId, Instant now) {
        this.employeeId = employeeId;
        this.createdByUserId = createdByUserId;
        this.createdAt = now;
        update(details, now);
    }

    /** The editable fields. */
    record Details(UUID typeId, LocalDate issuedOn, @Nullable LocalDate expiresOn, @Nullable String certificateNumber,
                   @Nullable String issuer, @Nullable String notes, @Nullable UUID documentId) {
    }

    /** Applies an edit; a changed expiry date resets the reminders, so they come again for the new date. */
    void update(Details details, Instant now) {
        if (!Objects.equals(this.expiresOn, details.expiresOn())) {
            this.expiringNotifiedAt = null;
            this.expiredNotifiedAt = null;
        }
        this.typeId = details.typeId();
        this.issuedOn = details.issuedOn();
        this.expiresOn = details.expiresOn();
        this.certificateNumber = details.certificateNumber();
        this.issuer = details.issuer();
        this.notes = details.notes();
        this.documentId = details.documentId();
        this.updatedAt = now;
    }

    void expiringNotified(Instant now) {
        this.expiringNotifiedAt = now;
    }

    void expiredNotified(Instant now) {
        this.expiredNotifiedAt = now;
    }

    UUID getId() {
        return id;
    }

    long getVersion() {
        return version;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    UUID getTypeId() {
        return typeId;
    }

    LocalDate getIssuedOn() {
        return issuedOn;
    }

    @Nullable LocalDate getExpiresOn() {
        return expiresOn;
    }

    @Nullable String getCertificateNumber() {
        return certificateNumber;
    }

    @Nullable String getIssuer() {
        return issuer;
    }

    @Nullable String getNotes() {
        return notes;
    }

    @Nullable UUID getDocumentId() {
        return documentId;
    }

    @Nullable Instant getExpiringNotifiedAt() {
        return expiringNotifiedAt;
    }

    @Nullable Instant getExpiredNotifiedAt() {
        return expiredNotifiedAt;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }
}
