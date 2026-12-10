package com.fiberglassaa.notifications;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * A work reminder handled for an employee's work day; unique per employee, day and kind. Rows are written by
 * {@link WorkReminderRepository#claim} only.
 */
@Entity
@Table(name = "work_reminders")
public class WorkReminder {

    @Id
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private WorkReminderKind kind;

    @Column(name = "due_at", nullable = false)
    private Instant dueAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** A push was queued (the employee had a device and wanted work reminders). */
    @Column(nullable = false)
    private boolean pushed;

    protected WorkReminder() {
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public LocalDate getWorkDate() {
        return workDate;
    }

    public WorkReminderKind getKind() {
        return kind;
    }

    public Instant getDueAt() {
        return dueAt;
    }

    public boolean isPushed() {
        return pushed;
    }
}
