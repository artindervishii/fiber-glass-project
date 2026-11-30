package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.JobSiteRef;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A job site the employee may work at on a given day. {@code assignedToday} is true for an explicit
 * job-site assignment, false when it comes from a project-wide assignment.
 */
public record AssignedJobSite(
        UUID id,
        String name,
        @Nullable String description,
        @Nullable String addressLine,
        @Nullable String postalCode,
        @Nullable String city,
        @Nullable Double latitude,
        @Nullable Double longitude,
        UUID projectId,
        String projectName,
        boolean assignedToday) {

    public JobSiteRef toRef() {
        return new JobSiteRef(id, name, addressLine);
    }
}
