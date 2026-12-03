package com.fiberglassaa.weekreview;

import com.fiberglassaa.weekreview.api.WeekReopenReason;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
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

/** The review of one employee's ISO week. Has no row while nobody reviewed the week (NOT_REVIEWED). */
@Entity
@Table(name = "week_reviews")
class WeekReview {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "week_start", nullable = false)
    private LocalDate weekStart;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private WeekReviewStatus status;

    @Column(name = "reviewed_at", nullable = false)
    private Instant reviewedAt;

    @Column(name = "reviewed_by_user_id")
    private @Nullable UUID reviewedByUserId;

    private @Nullable String message;

    @Column(name = "reopened_at")
    private @Nullable Instant reopenedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "reopen_reason")
    private @Nullable WeekReopenReason reopenReason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected WeekReview() {
    }

    WeekReview(UUID employeeId, LocalDate weekStart, WeekReviewStatus status, @Nullable UUID reviewerUserId,
               @Nullable String message, Instant now) {
        this.employeeId = employeeId;
        this.weekStart = weekStart;
        this.status = status;
        this.reviewedAt = now;
        this.reviewedByUserId = reviewerUserId;
        this.message = message;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** Approval or clarification request: the latest decision replaces the previous one. */
    void decide(WeekReviewStatus newStatus, @Nullable UUID reviewerUserId, @Nullable String newMessage, Instant now) {
        this.status = newStatus;
        this.reviewedAt = now;
        this.reviewedByUserId = reviewerUserId;
        this.message = newMessage;
        this.reopenedAt = null;
        this.reopenReason = null;
        this.updatedAt = now;
    }

    void reopen(WeekReopenReason reason, Instant now) {
        this.status = WeekReviewStatus.REOPENED;
        this.reopenedAt = now;
        this.reopenReason = reason;
        this.updatedAt = now;
    }

    UUID getId() {
        return id;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    LocalDate getWeekStart() {
        return weekStart;
    }

    WeekReviewStatus getStatus() {
        return status;
    }

    Instant getReviewedAt() {
        return reviewedAt;
    }

    @Nullable UUID getReviewedByUserId() {
        return reviewedByUserId;
    }

    @Nullable String getMessage() {
        return message;
    }

    @Nullable Instant getReopenedAt() {
        return reopenedAt;
    }

    @Nullable WeekReopenReason getReopenReason() {
        return reopenReason;
    }

    long getVersion() {
        return version;
    }
}
