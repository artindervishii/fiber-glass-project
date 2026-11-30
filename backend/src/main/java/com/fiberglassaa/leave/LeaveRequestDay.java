package com.fiberglassaa.leave;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.LocalDate;

/** A working day a leave request covers, fixed at submission. */
@Embeddable
public class LeaveRequestDay {

    @Column(name = "leave_date", nullable = false)
    private LocalDate date;

    @Column(nullable = false)
    private boolean paid;

    protected LeaveRequestDay() {
    }

    LeaveRequestDay(LocalDate date, boolean paid) {
        this.date = date;
        this.paid = paid;
    }

    public LocalDate getDate() {
        return date;
    }

    public boolean isPaid() {
        return paid;
    }
}
