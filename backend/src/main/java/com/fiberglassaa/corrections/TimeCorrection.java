package com.fiberglassaa.corrections;

import com.fiberglassaa.corrections.api.CorrectionReason;
import com.fiberglassaa.corrections.api.CorrectionStatus;
import com.fiberglassaa.corrections.api.CorrectionType;
import com.fiberglassaa.corrections.api.TimeValues;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** A time correction request with the recorded values at submission and the requested ones. */
@Entity
@Table(name = "time_corrections")
class TimeCorrection {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false, updatable = false)
    private UUID employeeId;

    @Column(name = "work_date", nullable = false, updatable = false)
    private LocalDate workDate;

    @Column(name = "session_id", updatable = false)
    private @Nullable UUID sessionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 20)
    private CorrectionType type;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_code", nullable = false, updatable = false, length = 30)
    private CorrectionReason reasonCode;

    @Column(updatable = false, length = 500)
    private @Nullable String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CorrectionStatus status;

    @Column(name = "original_start_at", updatable = false)
    private @Nullable Instant originalStartAt;

    @Column(name = "original_end_at", updatable = false)
    private @Nullable Instant originalEndAt;

    @Column(name = "original_break_minutes", updatable = false)
    private @Nullable Integer originalBreakMinutes;

    @Column(name = "requested_start_at", updatable = false)
    private @Nullable Instant requestedStartAt;

    @Column(name = "requested_end_at", updatable = false)
    private @Nullable Instant requestedEndAt;

    @Column(name = "requested_break_minutes", updatable = false)
    private @Nullable Integer requestedBreakMinutes;

    @Column(name = "requested_worked_minutes", updatable = false)
    private @Nullable Integer requestedWorkedMinutes;

    @Column(name = "proposal_start_at")
    private @Nullable Instant proposalStartAt;

    @Column(name = "proposal_end_at")
    private @Nullable Instant proposalEndAt;

    @Column(name = "proposal_break_minutes")
    private @Nullable Integer proposalBreakMinutes;

    @Column(name = "submitted_at", nullable = false, updatable = false)
    private Instant submittedAt;

    @Column(name = "cancelled_at")
    private @Nullable Instant cancelledAt;

    @Column(name = "decided_at")
    private @Nullable Instant decidedAt;

    @Column(name = "decided_by_user_id")
    private @Nullable UUID decidedByUserId;

    @Column(length = 500)
    private @Nullable String response;

    @Column(name = "applied_session_id")
    private @Nullable UUID appliedSessionId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected TimeCorrection() {
    }

    TimeCorrection(UUID employeeId, LocalDate workDate, @Nullable UUID sessionId, CorrectionType type,
                   CorrectionReason reasonCode, @Nullable String note, @Nullable TimeValues original,
                   TimeValues requested, @Nullable Integer requestedWorkedMinutes, Instant now) {
        this.employeeId = employeeId;
        this.workDate = workDate;
        this.sessionId = sessionId;
        this.type = type;
        this.reasonCode = reasonCode;
        this.note = note;
        this.status = CorrectionStatus.PENDING;
        if (original != null) {
            this.originalStartAt = original.startAt();
            this.originalEndAt = original.endAt();
            this.originalBreakMinutes = original.breakMinutes();
        }
        this.requestedStartAt = requested.startAt();
        this.requestedEndAt = requested.endAt();
        this.requestedBreakMinutes = requested.breakMinutes();
        this.requestedWorkedMinutes = requestedWorkedMinutes;
        this.submittedAt = now;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void cancel(Instant now) {
        status = CorrectionStatus.CANCELLED;
        cancelledAt = now;
        updatedAt = now;
    }

    void approve(UUID userId, @Nullable String response, UUID appliedSessionId, Instant now) {
        status = CorrectionStatus.APPROVED;
        decidedByUserId = userId;
        decidedAt = now;
        this.response = response;
        this.appliedSessionId = appliedSessionId;
        updatedAt = now;
    }

    void reject(UUID userId, @Nullable String response, @Nullable TimeValues proposal, Instant now) {
        status = CorrectionStatus.REJECTED;
        decidedByUserId = userId;
        decidedAt = now;
        this.response = response;
        if (proposal != null) {
            proposalStartAt = proposal.startAt();
            proposalEndAt = proposal.endAt();
            proposalBreakMinutes = proposal.breakMinutes();
        }
        updatedAt = now;
    }

    @Nullable TimeValues original() {
        if (originalStartAt == null && originalEndAt == null && originalBreakMinutes == null) {
            return null;
        }
        return new TimeValues(originalStartAt, originalEndAt, originalBreakMinutes);
    }

    TimeValues requested() {
        return new TimeValues(requestedStartAt, requestedEndAt, requestedBreakMinutes);
    }

    @Nullable TimeValues proposal() {
        if (proposalStartAt == null && proposalEndAt == null && proposalBreakMinutes == null) {
            return null;
        }
        return new TimeValues(proposalStartAt, proposalEndAt, proposalBreakMinutes);
    }

    UUID getId() {
        return id;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    LocalDate getWorkDate() {
        return workDate;
    }

    @Nullable UUID getSessionId() {
        return sessionId;
    }

    CorrectionType getType() {
        return type;
    }

    CorrectionReason getReasonCode() {
        return reasonCode;
    }

    @Nullable String getNote() {
        return note;
    }

    CorrectionStatus getStatus() {
        return status;
    }

    @Nullable Integer getRequestedWorkedMinutes() {
        return requestedWorkedMinutes;
    }

    Instant getSubmittedAt() {
        return submittedAt;
    }

    @Nullable Instant getDecidedAt() {
        return decidedAt;
    }

    @Nullable UUID getDecidedByUserId() {
        return decidedByUserId;
    }

    @Nullable String getResponse() {
        return response;
    }

    long getVersion() {
        return version;
    }
}
