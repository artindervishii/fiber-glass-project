package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.attendance.api.LocationStatus;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** Projection row of one working session; rebuilt from the events, never edited by hand. */
@Entity
@Table(name = "work_sessions")
class WorkSession {

    /** ID of the session's start event. */
    @Id
    private UUID id;

    @Column(name = "employee_id", nullable = false, updatable = false)
    private UUID employeeId;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "ended_at")
    private @Nullable Instant endedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "end_kind", nullable = false, length = 20)
    private SessionEndKind endKind;

    @Column(name = "stop_event_id")
    private @Nullable UUID stopEventId;

    @Column(name = "job_site_id")
    private @Nullable UUID jobSiteId;

    @Enumerated(EnumType.STRING)
    @Column(name = "start_location_status", length = 20)
    private @Nullable LocationStatus startLocationStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "stop_location_status", length = 20)
    private @Nullable LocationStatus stopLocationStatus;

    @Column(name = "break_override_minutes")
    private @Nullable Integer breakOverrideMinutes;

    @Column(name = "limit_confirmed", nullable = false)
    private boolean limitConfirmed;

    @Column(name = "needs_review", nullable = false)
    private boolean needsReview;

    @Column(nullable = false)
    private boolean corrected;

    @Column(nullable = false)
    private boolean overdue;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "work_session_breaks", joinColumns = @JoinColumn(name = "session_id"))
    @OrderColumn(name = "position")
    private List<Break> breaks = new ArrayList<>();

    protected WorkSession() {
    }

    WorkSession(UUID id, UUID employeeId) {
        this.id = id;
        this.employeeId = employeeId;
    }

    /** Copies the projected values. */
    void update(SessionProjector.Session session, @Nullable UUID stopEventId, Instant now) {
        this.workDate = session.workDate();
        this.startedAt = session.startedAt();
        this.endedAt = session.endedAt();
        this.endKind = session.endKind();
        this.stopEventId = stopEventId;
        this.jobSiteId = session.jobSiteId();
        this.startLocationStatus = session.startLocationStatus();
        this.stopLocationStatus = session.stopLocationStatus();
        this.breakOverrideMinutes = session.breakOverrideMinutes();
        this.limitConfirmed = session.limitConfirmed();
        this.needsReview = session.needsReview();
        this.corrected = session.corrected();
        this.overdue = session.overdue();
        List<Break> projected = session.breaks().stream().map(b -> new Break(b.startedAt(), b.endedAt())).toList();
        if (!projected.equals(breaks)) {
            breaks.clear();
            breaks.addAll(projected);
        }
        this.updatedAt = now;
    }

    SessionView toView() {
        return new SessionView(id, employeeId, workDate, startedAt, endedAt, endKind, overdue, jobSiteId,
                startLocationStatus, stopLocationStatus, stopEventId,
                breaks.stream().map(b -> new BreakPeriod(b.startedAt, b.endedAt)).toList(), breakOverrideMinutes,
                limitConfirmed, needsReview, corrected);
    }

    UUID getId() {
        return id;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    Instant getStartedAt() {
        return startedAt;
    }

    @Nullable Instant getEndedAt() {
        return endedAt;
    }

    @Embeddable
    static class Break {

        @Column(name = "started_at", nullable = false)
        private Instant startedAt;

        @Column(name = "ended_at")
        private @Nullable Instant endedAt;

        protected Break() {
        }

        Break(Instant startedAt, @Nullable Instant endedAt) {
            this.startedAt = startedAt;
            this.endedAt = endedAt;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Break that && startedAt.equals(that.startedAt)
                    && java.util.Objects.equals(endedAt, that.endedAt);
        }

        @Override
        public int hashCode() {
            return java.util.Objects.hash(startedAt, endedAt);
        }
    }
}
