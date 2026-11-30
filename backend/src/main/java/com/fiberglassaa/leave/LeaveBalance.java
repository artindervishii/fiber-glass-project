package com.fiberglassaa.leave;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

/** Entitlement and carry-over of one employee for one year, as set by HR. */
@Entity
@Table(name = "leave_balances")
public class LeaveBalance {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(nullable = false)
    private int year;

    @Column(name = "entitlement_days", nullable = false)
    private int entitlementDays;

    @Column(name = "carried_over_days", nullable = false)
    private int carriedOverDays;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected LeaveBalance() {
    }

    LeaveBalance(UUID employeeId, int year, int entitlementDays, int carriedOverDays, Instant now) {
        this.employeeId = employeeId;
        this.year = year;
        this.entitlementDays = entitlementDays;
        this.carriedOverDays = carriedOverDays;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void update(int entitlementDays, int carriedOverDays, Instant now) {
        this.entitlementDays = entitlementDays;
        this.carriedOverDays = carriedOverDays;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public int getYear() {
        return year;
    }

    public int getEntitlementDays() {
        return entitlementDays;
    }

    public int getCarriedOverDays() {
        return carriedOverDays;
    }

    public long getVersion() {
        return version;
    }
}
