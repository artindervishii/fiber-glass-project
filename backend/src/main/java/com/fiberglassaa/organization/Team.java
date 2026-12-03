package com.fiberglassaa.organization;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** A crew. Members and supervisors are employee IDs (owned by the identity module). */
@Entity
@Table(name = "teams")
public class Team {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(nullable = false, unique = true, length = 100)
    private String name;

    @Column(length = 500)
    private @Nullable String description;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "min_crew")
    private @Nullable Integer minCrew;

    @ElementCollection
    @CollectionTable(name = "team_members", joinColumns = @JoinColumn(name = "team_id"))
    @Column(name = "employee_id", nullable = false)
    private Set<UUID> memberIds = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "team_supervisors", joinColumns = @JoinColumn(name = "team_id"))
    @Column(name = "employee_id", nullable = false)
    private Set<UUID> supervisorIds = new HashSet<>();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected Team() {
    }

    public Team(String name, @Nullable String description, Instant now) {
        this.name = name;
        this.description = description;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void update(String name, @Nullable String description, boolean active, Instant now) {
        this.name = name;
        this.description = description;
        this.active = active;
        this.updatedAt = now;
    }

    /** Minimum crew on site for leave staffing warnings; null for none. */
    public void setMinCrew(@Nullable Integer minCrew, Instant now) {
        this.minCrew = minCrew;
        this.updatedAt = now;
    }

    public @Nullable Integer getMinCrew() {
        return minCrew;
    }

    public boolean addMember(UUID employeeId, Instant now) {
        boolean added = memberIds.add(employeeId);
        if (added) {
            updatedAt = now;
        }
        return added;
    }

    public boolean removeMember(UUID employeeId, Instant now) {
        boolean removed = memberIds.remove(employeeId);
        if (removed) {
            updatedAt = now;
        }
        return removed;
    }

    public boolean addSupervisor(UUID employeeId, Instant now) {
        boolean added = supervisorIds.add(employeeId);
        if (added) {
            updatedAt = now;
        }
        return added;
    }

    public boolean removeSupervisor(UUID employeeId, Instant now) {
        boolean removed = supervisorIds.remove(employeeId);
        if (removed) {
            updatedAt = now;
        }
        return removed;
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public @Nullable String getDescription() {
        return description;
    }

    public boolean isActive() {
        return active;
    }

    public Set<UUID> getMemberIds() {
        return memberIds;
    }

    public Set<UUID> getSupervisorIds() {
        return supervisorIds;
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
