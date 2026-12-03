package com.fiberglassaa.leave;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** Days HR added to or took from one year's annual leave, with the reason. Never edited: a correction is another one. */
@Entity
@Table(name = "leave_balance_adjustments")
class LeaveBalanceAdjustment {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(nullable = false)
    private int year;

    @Column(nullable = false)
    private int days;

    @Column(nullable = false, length = 500)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by_user_id")
    private @Nullable UUID createdByUserId;

    protected LeaveBalanceAdjustment() {
    }

    LeaveBalanceAdjustment(UUID employeeId, int year, int days, String reason, Instant createdAt,
                           @Nullable UUID createdByUserId) {
        this.employeeId = employeeId;
        this.year = year;
        this.days = days;
        this.reason = reason;
        this.createdAt = createdAt;
        this.createdByUserId = createdByUserId;
    }

    UUID getId() {
        return id;
    }

    UUID getEmployeeId() {
        return employeeId;
    }

    int getYear() {
        return year;
    }

    int getDays() {
        return days;
    }

    String getReason() {
        return reason;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    @Nullable UUID getCreatedByUserId() {
        return createdByUserId;
    }
}
