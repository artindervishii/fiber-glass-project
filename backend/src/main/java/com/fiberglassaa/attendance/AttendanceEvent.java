package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.attendance.api.ResolutionDecision;
import com.fiberglassaa.common.error.ErrorCode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/**
 * A stored attendance event. What the device sent ({@code occurredAt}, location, job site) is never
 * changed; corrections and supervisor decisions set {@code correctedOccurredAt} and the resolution.
 */
@Entity
@Table(name = "attendance_events")
class AttendanceEvent {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false, updatable = false)
    private UUID employeeId;

    @Column(name = "client_event_id", nullable = false, updatable = false)
    private UUID clientEventId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 20)
    private EventSource source;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 20)
    private AttendanceEventType type;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "corrected_occurred_at")
    private @Nullable Instant correctedOccurredAt;

    @Column(name = "effective_at", nullable = false)
    private Instant effectiveAt;

    @Column(name = "received_at", nullable = false, updatable = false)
    private Instant receivedAt;

    @Column(name = "client_sent_at", updatable = false)
    private @Nullable Instant clientSentAt;

    @Column(name = "clock_skew_seconds", updatable = false)
    private @Nullable Long clockSkewSeconds;

    @Column(name = "large_clock_skew", nullable = false, updatable = false)
    private boolean largeClockSkew;

    @Column(name = "time_zone", nullable = false, updatable = false, length = 64)
    private String timeZone;

    @Column(name = "device_id", nullable = false, updatable = false, length = 100)
    private String deviceId;

    @Column(name = "job_site_id", updatable = false)
    private @Nullable UUID jobSiteId;

    @Enumerated(EnumType.STRING)
    @Column(name = "location_status", updatable = false, length = 20)
    private @Nullable LocationStatus locationStatus;

    @Column(updatable = false)
    private @Nullable Double latitude;

    @Column(updatable = false)
    private @Nullable Double longitude;

    @Column(name = "accuracy_meters", updatable = false)
    private @Nullable Double accuracyMeters;

    @Column(updatable = false, length = 255)
    private @Nullable String address;

    @Column(name = "voids_client_event_id", updatable = false)
    private @Nullable UUID voidsClientEventId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private EventGate gate;

    @Enumerated(EnumType.STRING)
    @Column(name = "gate_code", length = 60)
    private @Nullable ErrorCode gateCode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AttendanceEventStatus status;

    @Enumerated(EnumType.STRING)
    @Column(length = 60)
    private @Nullable ErrorCode code;

    @Column(name = "session_id")
    private @Nullable UUID sessionId;

    @Column(name = "work_date")
    private @Nullable LocalDate workDate;

    @Column(name = "corrected_break_minutes")
    private @Nullable Integer correctedBreakMinutes;

    @Column(name = "created_by_correction_id", updatable = false)
    private @Nullable UUID createdByCorrectionId;

    @Column(name = "corrected_by_correction_id")
    private @Nullable UUID correctedByCorrectionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "resolution_decision", length = 10)
    private @Nullable ResolutionDecision resolutionDecision;

    @Column(name = "resolution_corrected_at")
    private @Nullable Instant resolutionCorrectedAt;

    @Column(name = "resolution_note", length = 500)
    private @Nullable String resolutionNote;

    @Column(name = "resolved_at")
    private @Nullable Instant resolvedAt;

    @Column(name = "resolved_by_user_id")
    private @Nullable UUID resolvedByUserId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected AttendanceEvent() {
    }

    private AttendanceEvent(UUID employeeId, UUID clientEventId, EventSource source, AttendanceEventType type,
                            Instant occurredAt, Instant receivedAt, String timeZone, String deviceId, EventGate gate,
                            @Nullable ErrorCode gateCode) {
        this.employeeId = employeeId;
        this.clientEventId = clientEventId;
        this.source = source;
        this.type = type;
        this.occurredAt = occurredAt;
        this.effectiveAt = occurredAt;
        this.receivedAt = receivedAt;
        this.timeZone = timeZone;
        this.deviceId = deviceId;
        this.gate = gate;
        this.gateCode = gateCode;
        this.status = switch (gate) {
            case ACCEPT -> AttendanceEventStatus.ACCEPTED;
            case REVIEW -> AttendanceEventStatus.NEEDS_REVIEW;
            case REJECT -> AttendanceEventStatus.REJECTED;
        };
        this.code = gate == EventGate.ACCEPT ? null : gateCode;
        this.createdAt = receivedAt;
        this.updatedAt = receivedAt;
    }

    /** An event from the device outbox, before the state machine has seen it. */
    static AttendanceEvent fromDevice(UUID employeeId, UUID clientEventId, AttendanceEventType type, Instant occurredAt,
                                      Instant receivedAt, Instant clientSentAt, long clockSkewSeconds,
                                      boolean largeClockSkew, String timeZone, String deviceId, EventGate gate,
                                      @Nullable ErrorCode gateCode) {
        AttendanceEvent event = new AttendanceEvent(employeeId, clientEventId, EventSource.DEVICE, type, occurredAt,
                receivedAt, timeZone, deviceId, gate, gateCode);
        event.clientSentAt = clientSentAt;
        event.clockSkewSeconds = clockSkewSeconds;
        event.largeClockSkew = largeClockSkew;
        return event;
    }

    /** The stop the server adds when an unconfirmed session runs past its day; flagged for review. */
    static AttendanceEvent systemStop(UUID employeeId, UUID clientEventId, Instant at, Instant now, String timeZone) {
        return new AttendanceEvent(employeeId, clientEventId, EventSource.SYSTEM, AttendanceEventType.WORK_STOP, at,
                now, timeZone, "system", EventGate.REVIEW, null);
    }

    /** A start or stop added by an approved correction. */
    static AttendanceEvent fromCorrection(UUID employeeId, UUID clientEventId, AttendanceEventType type, Instant at,
                                          Instant now, String timeZone, UUID correctionId) {
        AttendanceEvent event = new AttendanceEvent(employeeId, clientEventId, EventSource.CORRECTION, type, at, now,
                timeZone, "correction", EventGate.ACCEPT, null);
        event.createdByCorrectionId = correctionId;
        return event;
    }

    void setLocation(LocationStatus status, @Nullable Double latitude, @Nullable Double longitude,
                     @Nullable Double accuracyMeters, @Nullable String address) {
        this.locationStatus = status;
        this.latitude = latitude;
        this.longitude = longitude;
        this.accuracyMeters = accuracyMeters;
        this.address = address;
    }

    void setJobSiteId(@Nullable UUID jobSiteId) {
        this.jobSiteId = jobSiteId;
    }

    void setVoidsClientEventId(@Nullable UUID voidsClientEventId) {
        this.voidsClientEventId = voidsClientEventId;
    }

    /** Applies the state machine's verdict; returns whether anything changed. */
    boolean applyVerdict(AttendanceEventStatus newStatus, @Nullable ErrorCode newCode, @Nullable UUID newSessionId,
                         @Nullable LocalDate newWorkDate, Instant now) {
        if (status == newStatus && code == newCode && Objects.equals(sessionId, newSessionId)
                && Objects.equals(workDate, newWorkDate)) {
            return false;
        }
        status = newStatus;
        code = newCode;
        sessionId = newSessionId;
        workDate = newWorkDate;
        updatedAt = now;
        return true;
    }

    /** Moves a system stop that is still derived (not pinned) to another time. */
    void moveSystemStop(Instant at, Instant now) {
        if (!occurredAt.equals(at)) {
            occurredAt = at;
            effectiveAt = at;
            updatedAt = now;
        }
    }

    /** The effective time chosen by a correction; the original {@code occurredAt} stays. */
    void correctTime(Instant at, UUID correctionId, Instant now) {
        correctedOccurredAt = at;
        effectiveAt = at;
        correctedByCorrectionId = correctionId;
        updatedAt = now;
    }

    void correctBreak(int breakMinutes, UUID correctionId, Instant now) {
        correctedBreakMinutes = breakMinutes;
        correctedByCorrectionId = correctionId;
        updatedAt = now;
    }

    /** A correction confirmed a system stop: it becomes a real clock-out. */
    void pinSystemStop(Instant at, UUID correctionId, Instant now) {
        gate = EventGate.ACCEPT;
        gateCode = null;
        correctTime(at, correctionId, now);
    }

    void resolve(ResolutionDecision decision, @Nullable Instant correctedAt, @Nullable String note, UUID userId,
                 Instant now) {
        resolutionDecision = decision;
        resolutionCorrectedAt = correctedAt;
        resolutionNote = note;
        resolvedAt = now;
        resolvedByUserId = userId;
        if (correctedAt != null) {
            correctedOccurredAt = correctedAt;
            effectiveAt = correctedAt;
        }
        updatedAt = now;
    }

    /** A system stop the projection derives (not confirmed by a correction or a supervisor). */
    boolean isDerivedSystemStop() {
        return source == EventSource.SYSTEM && gate != EventGate.ACCEPT
                && resolutionDecision != ResolutionDecision.ACCEPT;
    }

    boolean isCorrected() {
        return correctedOccurredAt != null || createdByCorrectionId != null || correctedBreakMinutes != null;
    }

    UUID getId() {
        return id;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    UUID getClientEventId() {
        return clientEventId;
    }

    EventSource getSource() {
        return source;
    }

    AttendanceEventType getType() {
        return type;
    }

    Instant getOccurredAt() {
        return occurredAt;
    }

    @Nullable Instant getCorrectedOccurredAt() {
        return correctedOccurredAt;
    }

    Instant getEffectiveAt() {
        return effectiveAt;
    }

    Instant getReceivedAt() {
        return receivedAt;
    }

    @Nullable Instant getClientSentAt() {
        return clientSentAt;
    }

    @Nullable Long getClockSkewSeconds() {
        return clockSkewSeconds;
    }

    boolean isLargeClockSkew() {
        return largeClockSkew;
    }

    String getTimeZone() {
        return timeZone;
    }

    String getDeviceId() {
        return deviceId;
    }

    @Nullable UUID getJobSiteId() {
        return jobSiteId;
    }

    @Nullable LocationStatus getLocationStatus() {
        return locationStatus;
    }

    @Nullable Double getLatitude() {
        return latitude;
    }

    @Nullable Double getLongitude() {
        return longitude;
    }

    @Nullable Double getAccuracyMeters() {
        return accuracyMeters;
    }

    @Nullable String getAddress() {
        return address;
    }

    @Nullable UUID getVoidsClientEventId() {
        return voidsClientEventId;
    }

    EventGate getGate() {
        return gate;
    }

    @Nullable ErrorCode getGateCode() {
        return gateCode;
    }

    AttendanceEventStatus getStatus() {
        return status;
    }

    @Nullable ErrorCode getCode() {
        return code;
    }

    @Nullable UUID getSessionId() {
        return sessionId;
    }

    @Nullable LocalDate getWorkDate() {
        return workDate;
    }

    @Nullable Integer getCorrectedBreakMinutes() {
        return correctedBreakMinutes;
    }

    @Nullable UUID getCreatedByCorrectionId() {
        return createdByCorrectionId;
    }

    @Nullable ResolutionDecision getResolutionDecision() {
        return resolutionDecision;
    }

    @Nullable Instant getResolutionCorrectedAt() {
        return resolutionCorrectedAt;
    }

    @Nullable String getResolutionNote() {
        return resolutionNote;
    }

    @Nullable Instant getResolvedAt() {
        return resolvedAt;
    }

    @Nullable UUID getResolvedByUserId() {
        return resolvedByUserId;
    }
}
