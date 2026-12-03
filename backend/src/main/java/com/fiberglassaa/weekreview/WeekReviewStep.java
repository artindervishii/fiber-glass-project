package com.fiberglassaa.weekreview;

import com.fiberglassaa.weekreview.api.WeekReopenReason;
import com.fiberglassaa.weekreview.api.WeekReviewAction;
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

/** One step of a week's review history; never changed once written. */
@Entity
@Table(name = "week_review_history")
class WeekReviewStep {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "week_review_id", nullable = false)
    private UUID weekReviewId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private WeekReviewAction action;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "by_user_id")
    private @Nullable UUID byUserId;

    private @Nullable String message;

    @Enumerated(EnumType.STRING)
    @Column(name = "reopen_reason")
    private @Nullable WeekReopenReason reopenReason;

    protected WeekReviewStep() {
    }

    WeekReviewStep(UUID weekReviewId, WeekReviewAction action, Instant occurredAt, @Nullable UUID byUserId,
                   @Nullable String message, @Nullable WeekReopenReason reopenReason) {
        this.weekReviewId = weekReviewId;
        this.action = action;
        this.occurredAt = occurredAt;
        this.byUserId = byUserId;
        this.message = message;
        this.reopenReason = reopenReason;
    }

    UUID getId() {
        return id;
    }

    UUID getWeekReviewId() {
        return weekReviewId;
    }

    WeekReviewAction getAction() {
        return action;
    }

    Instant getOccurredAt() {
        return occurredAt;
    }

    @Nullable UUID getByUserId() {
        return byUserId;
    }

    @Nullable String getMessage() {
        return message;
    }

    @Nullable WeekReopenReason getReopenReason() {
        return reopenReason;
    }
}
