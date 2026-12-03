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

/** A team assigned to a project, optionally one job site of it, for a date range (inclusive). */
@Entity
@Table(name = "project_team_assignments")
public class ProjectTeamAssignment {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "project_id", nullable = false)
    private UUID projectId;

    @Column(name = "team_id", nullable = false)
    private UUID teamId;

    @Column(name = "job_site_id")
    private @Nullable UUID jobSiteId;

    @Column(name = "valid_from", nullable = false)
    private LocalDate validFrom;

    @Column(name = "valid_to")
    private @Nullable LocalDate validTo;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected ProjectTeamAssignment() {
    }

    ProjectTeamAssignment(UUID projectId, UUID teamId, @Nullable UUID jobSiteId, LocalDate validFrom,
                          @Nullable LocalDate validTo, Instant now) {
        this.projectId = projectId;
        this.teamId = teamId;
        this.jobSiteId = jobSiteId;
        this.validFrom = validFrom;
        this.validTo = validTo;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public UUID getTeamId() {
        return teamId;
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
