package com.fiberglassaa.reports.api;

public enum ReportParameterType {
    DATE,
    YEAR,
    /** A team ID (pick from GET /teams). */
    TEAM,
    /** An employee ID (pick from GET /employees). */
    EMPLOYEE,
    TEXT,
    BOOLEAN,
    /** One of allowedValues. */
    ENUM,
    /** A project ID (pick from GET /projects). */
    PROJECT
}
