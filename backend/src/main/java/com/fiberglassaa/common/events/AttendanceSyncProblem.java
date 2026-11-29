package com.fiberglassaa.common.events;

import java.util.List;
import java.util.UUID;

/** Synced attendance events were rejected or need review. */
public record AttendanceSyncProblem(UUID employeeId, List<UUID> eventIds) {

    public AttendanceSyncProblem {
        eventIds = List.copyOf(eventIds);
    }
}
