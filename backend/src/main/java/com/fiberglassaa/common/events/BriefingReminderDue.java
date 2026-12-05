package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Pending recipients of a safety briefing are reminded. {@code occasion} tells reminders apart (e.g. the manual
 * reminder's time, {@code DUE_SOON}, {@code OVERDUE}) so each one is delivered once per employee.
 */
public record BriefingReminderDue(UUID briefingId, String title, LocalDate dueOn, List<UUID> employeeIds,
                                  String occasion) {

    public BriefingReminderDue {
        employeeIds = List.copyOf(employeeIds);
    }
}
