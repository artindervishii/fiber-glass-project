package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** A safety briefing was published to these employees, or they were added to it later. */
public record BriefingAssigned(UUID briefingId, String title, LocalDate dueOn, List<UUID> employeeIds) {

    public BriefingAssigned {
        employeeIds = List.copyOf(employeeIds);
    }
}
