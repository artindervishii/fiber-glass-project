package com.fiberglassaa.reports.api;

public enum ReportScheduleFrequency {
    DAILY,
    /** On dayOfWeek. */
    WEEKLY,
    /** On dayOfMonth (1–28, so every month has it). */
    MONTHLY
}
