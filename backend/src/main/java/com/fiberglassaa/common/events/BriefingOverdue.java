package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/**
 * A published briefing has recipients past its due date on {@code day} (company time zone): holders of
 * briefings.manage get a dashboard alert, at most one per briefing and day.
 */
public record BriefingOverdue(UUID briefingId, String title, LocalDate dueOn, int overdueRecipients, LocalDate day) {
}
