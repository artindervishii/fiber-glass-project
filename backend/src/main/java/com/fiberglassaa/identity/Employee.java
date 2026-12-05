package com.fiberglassaa.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
@Table(name = "employees")
public class Employee {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "user_id")
    private @Nullable UUID userId;

    @Column(name = "employee_number", nullable = false, length = 30)
    private String employeeNumber;

    @Column(name = "first_name", nullable = false, length = 100)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 100)
    private String lastName;

    @Column(length = 254)
    private @Nullable String email;

    @Column(length = 50)
    private @Nullable String phone;

    @Column(name = "job_title", length = 150)
    private @Nullable String jobTitle;

    @Column(name = "time_zone", nullable = false, length = 64)
    private String timeZone;

    @Column(name = "holiday_region", nullable = false, length = 10)
    private String holidayRegion;

    @Column(name = "work_schedule_id", nullable = false)
    private UUID workScheduleId;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "hired_on")
    private @Nullable LocalDate hiredOn;

    @Column(name = "left_on")
    private @Nullable LocalDate leftOn;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** Set while the employee is inactive: when they were deactivated. */
    @Column(name = "deactivated_at")
    private @Nullable Instant deactivatedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected Employee() {
    }

    public Employee(String employeeNumber, String firstName, String lastName, String timeZone, String holidayRegion,
                    UUID workScheduleId, Instant now) {
        this.employeeNumber = employeeNumber;
        this.firstName = firstName;
        this.lastName = lastName;
        this.timeZone = timeZone;
        this.holidayRegion = holidayRegion;
        this.workScheduleId = workScheduleId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void linkUser(UUID userId) {
        this.userId = userId;
    }

    public void updateDetails(String firstName, String lastName, @Nullable String email, @Nullable String phone,
                              @Nullable String jobTitle, String timeZone, String holidayRegion, UUID workScheduleId,
                              @Nullable LocalDate hiredOn, @Nullable LocalDate leftOn, Instant now) {
        this.firstName = firstName;
        this.lastName = lastName;
        this.email = email;
        this.phone = phone;
        this.jobTitle = jobTitle;
        this.timeZone = timeZone;
        this.holidayRegion = holidayRegion;
        this.workScheduleId = workScheduleId;
        this.hiredOn = hiredOn;
        this.leftOn = leftOn;
        this.updatedAt = now;
    }

    /** Marks a change that lives outside this row (such as the account's roles), so the version moves on. */
    public void touch(Instant now) {
        this.updatedAt = now;
    }

    public void setActive(boolean active, Instant now) {
        if (this.active != active) {
            this.deactivatedAt = active ? null : now;
        }
        this.active = active;
        this.updatedAt = now;
    }

    public String displayName() {
        return firstName + " " + lastName;
    }

    public UUID getId() {
        return id;
    }

    public @Nullable UUID getUserId() {
        return userId;
    }

    public String getEmployeeNumber() {
        return employeeNumber;
    }

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public @Nullable String getEmail() {
        return email;
    }

    public @Nullable String getPhone() {
        return phone;
    }

    public @Nullable String getJobTitle() {
        return jobTitle;
    }

    public String getTimeZone() {
        return timeZone;
    }

    public String getHolidayRegion() {
        return holidayRegion;
    }

    public UUID getWorkScheduleId() {
        return workScheduleId;
    }

    public boolean isActive() {
        return active;
    }

    public @Nullable LocalDate getHiredOn() {
        return hiredOn;
    }

    public @Nullable LocalDate getLeftOn() {
        return leftOn;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getVersion() {
        return version;
    }
}
