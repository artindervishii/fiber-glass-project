package com.fiberglassaa.organization;

/**
 * Clock-in and clock-out reminders from each worker's schedule.
 *
 * @param enabled         reminders are sent at all (default true)
 * @param followUpMinutes one follow-up comes this long after the scheduled time if the worker still has not clocked
 *                        in or out (default 15)
 */
public record WorkReminderPolicy(boolean enabled, int followUpMinutes) {
}
