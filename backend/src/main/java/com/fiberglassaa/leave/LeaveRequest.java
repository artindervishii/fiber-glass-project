package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** A leave request with the working days it covers. The employee and reviewers are referenced by ID. */
@Entity
@Table(name = "leave_requests")
public class LeaveRequest {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "request_number", nullable = false, unique = true, length = 20)
    private String requestNumber;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LeaveType type;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    @Column(name = "working_days", nullable = false)
    private int workingDays;

    @Column(name = "unpaid_days", nullable = false)
    private int unpaidDays;

    @Column(length = 500)
    private @Nullable String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LeaveRequestStatus status;

    @Column(name = "certificate_required", nullable = false)
    private boolean certificateRequired;

    @Column(name = "certificate_due_on")
    private @Nullable LocalDate certificateDueOn;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Column(name = "decided_at")
    private @Nullable Instant decidedAt;

    @Column(name = "decided_by_user_id")
    private @Nullable UUID decidedByUserId;

    @Column(name = "decided_by_employee_id")
    private @Nullable UUID decidedByEmployeeId;

    @Column(length = 500)
    private @Nullable String response;

    @Column(name = "cancelled_at")
    private @Nullable Instant cancelledAt;

    @ElementCollection
    @CollectionTable(name = "leave_request_days", joinColumns = @JoinColumn(name = "leave_request_id"))
    @OrderBy("date")
    private List<LeaveRequestDay> days = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "leave_request_documents", joinColumns = @JoinColumn(name = "leave_request_id"))
    @OrderBy("attachedAt")
    private List<AttachedDocument> documents = new ArrayList<>();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected LeaveRequest() {
    }

    LeaveRequest(String requestNumber, UUID employeeId, LeaveType type, LocalDate startDate, LocalDate endDate,
                 List<LeaveRequestDay> days, @Nullable String note, boolean certificateRequired,
                 @Nullable LocalDate certificateDueOn, Instant now) {
        this.requestNumber = requestNumber;
        this.employeeId = employeeId;
        this.type = type;
        this.startDate = startDate;
        this.endDate = endDate;
        this.days = new ArrayList<>(days);
        this.workingDays = days.size();
        this.unpaidDays = type == LeaveType.ANNUAL ? (int) days.stream().filter(day -> !day.isPaid()).count() : 0;
        this.note = note;
        this.status = LeaveRequestStatus.PENDING;
        this.certificateRequired = certificateRequired;
        this.certificateDueOn = certificateDueOn;
        this.submittedAt = now;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void attach(UUID documentId, Instant now) {
        documents.add(new AttachedDocument(documentId, now));
        updatedAt = now;
    }

    void decide(LeaveRequestStatus decision, UUID userId, @Nullable UUID employeeId, @Nullable String response,
                Instant now) {
        if (status != LeaveRequestStatus.PENDING
                || (decision != LeaveRequestStatus.APPROVED && decision != LeaveRequestStatus.REJECTED)) {
            throw new IllegalStateException("Only a pending request can be approved or rejected");
        }
        this.status = decision;
        this.decidedByUserId = userId;
        this.decidedByEmployeeId = employeeId;
        this.response = response;
        this.decidedAt = now;
        this.updatedAt = now;
    }

    void cancel(Instant now) {
        if (status != LeaveRequestStatus.PENDING && status != LeaveRequestStatus.APPROVED) {
            throw new IllegalStateException("Only a pending or approved request can be cancelled");
        }
        this.status = LeaveRequestStatus.CANCELLED;
        this.cancelledAt = now;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getRequestNumber() {
        return requestNumber;
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public LeaveType getType() {
        return type;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public int getWorkingDays() {
        return workingDays;
    }

    public int getUnpaidDays() {
        return unpaidDays;
    }

    public @Nullable String getNote() {
        return note;
    }

    public LeaveRequestStatus getStatus() {
        return status;
    }

    public boolean isCertificateRequired() {
        return certificateRequired;
    }

    public @Nullable LocalDate getCertificateDueOn() {
        return certificateDueOn;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public @Nullable Instant getDecidedAt() {
        return decidedAt;
    }

    public @Nullable UUID getDecidedByUserId() {
        return decidedByUserId;
    }

    public @Nullable UUID getDecidedByEmployeeId() {
        return decidedByEmployeeId;
    }

    public @Nullable String getResponse() {
        return response;
    }

    public @Nullable Instant getCancelledAt() {
        return cancelledAt;
    }

    public List<LeaveRequestDay> getDays() {
        return List.copyOf(days);
    }

    public List<AttachedDocument> getDocuments() {
        return List.copyOf(documents);
    }

    public long getVersion() {
        return version;
    }
}
