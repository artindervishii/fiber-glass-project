package com.fiberglassaa.organization.api;

/** When worked time counts as overtime. */
public enum OvertimeRule {
    /** Minutes beyond the employee's daily target from their work schedule. */
    AFTER_DAILY_TARGET,
    /** Minutes beyond the weekly target. */
    AFTER_WEEKLY_TARGET
}
