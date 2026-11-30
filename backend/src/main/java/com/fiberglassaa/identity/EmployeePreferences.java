package com.fiberglassaa.identity;

import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

/**
 * What the notifications module needs to address an employee: language for the text, the category
 * switches and quiet hours, and the time zone the quiet hours are meant in.
 */
public record EmployeePreferences(UUID employeeId, String language, ZoneId timeZone, NotificationSettings notifications) {

    /** Whether the instant falls in the employee's quiet hours, in their own time zone. */
    public boolean inQuietHours(Instant at) {
        return notifications.quietHours().contains(at.atZone(timeZone).toLocalTime());
    }
}
