package com.fiberglassaa.briefings.api;

/** Whether a recipient has confirmed the briefing. Overdue is PENDING after the due date (a separate flag). */
public enum BriefingRecipientStatus {
    PENDING,
    CONFIRMED
}
