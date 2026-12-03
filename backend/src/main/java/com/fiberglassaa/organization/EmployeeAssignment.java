package com.fiberglassaa.organization;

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

/** Employee ↔ project, optionally narrowed to one job site of the project, for a date range (inclusive). */
@Entity
@Table(name = "employee_assignments")
public class EmployeeAssignment {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "project_id", nullable = false)
    private UUID projectId;

    @Column(name = "job_site_id")
    private @Nullable UUID jobSiteId;

    @Column(name = "valid_from", nullable = false)
    private LocalDate validFrom;

    @Column(name = "valid_to")
    private @Nullable LocalDate validTo;

    /** The team assignment that created this one for a team member; null for assignments made one by one. */
    @Column(name = "team_assignment_id")
    private @Nullable UUID teamAssignmentId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected EmployeeAssignment() {
    }

    public EmployeeAssignment(UUID employeeId, UUID projectId, @Nullable UUID jobSiteId, LocalDate validFrom,
                              @Nullable LocalDate validTo, Instant now) {
        this.employeeId = employeeId;
        this.projectId = projectId;
        this.jobSiteId = jobSiteId;
        this.validFrom = validFrom;
        this.validTo = validTo;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** A team member's assignment created by a team assignment. */
    EmployeeAssignment(UUID employeeId, ProjectTeamAssignment team, LocalDate validFrom, Instant now) {
        this(employeeId, team.getProjectId(), team.getJobSiteId(), validFrom, team.getValidTo(), now);
        this.teamAssignmentId = team.getId();
    }

    /** Ends the assignment on the date (inclusive). */
    void endOn(LocalDate date, Instant now) {
        this.validTo = date;
        this.updatedAt = now;
    }

    public void update(@Nullable UUID jobSiteId, LocalDate validFrom, @Nullable LocalDate validTo, Instant now) {
        this.jobSiteId = jobSiteId;
        this.validFrom = validFrom;
        this.validTo = validTo;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmployeeId() {
        return employeeId;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public @Nullable UUID getJobSiteId() {
        return jobSiteId;
    }

    public LocalDate getValidFrom() {
        return validFrom;
    }

    public @Nullable LocalDate getValidTo() {
        return validTo;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public long getVersion() {
        return version;
    }
}
