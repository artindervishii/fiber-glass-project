package com.fiberglassaa.briefings;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** One employee who has to confirm a published briefing, with every try counted. */
@Entity
@Table(name = "briefing_recipients")
class BriefingRecipient {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Version
    private long version;

    @Column(name = "briefing_id", nullable = false, updatable = false)
    private UUID briefingId;

    @Column(name = "employee_id", nullable = false, updatable = false)
    private UUID employeeId;

    @Column(name = "added_at", nullable = false, updatable = false)
    private Instant addedAt;

    @Column(name = "confirmed_at")
    private @Nullable Instant confirmedAt;

    @Column(nullable = false)
    private int attempts;

    protected BriefingRecipient() {
    }

    BriefingRecipient(UUID briefingId, UUID employeeId, Instant addedAt) {
        this.briefingId = briefingId;
        this.employeeId = employeeId;
        this.addedAt = addedAt;
    }

    /** A try with wrong answers. */
    void failedAttempt() {
        attempts++;
    }

    void confirm(Instant now) {
        attempts++;
        confirmedAt = now;
    }

    boolean isConfirmed() {
        return confirmedAt != null;
    }

    UUID getBriefingId() {
        return briefingId;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    @Nullable Instant getConfirmedAt() {
        return confirmedAt;
    }

    int getAttempts() {
        return attempts;
    }
}
