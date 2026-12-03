package com.fiberglassaa.organization.api;

/** Which dashboard accounts must use two-step sign-in. The app (mobile sign-in) is never affected. */
public enum MfaRequirement {
    /** Nobody must; anyone may turn it on for themselves. */
    OFF,
    /**
     * Accounts with admin or HR permissions: employees.manage, roles.manage, settings.manage, leave.balances.manage
     * or documents.medical.read (any scope). Default.
     */
    PRIVILEGED,
    /** Every account that can use the dashboard. */
    ALL_DASHBOARD_USERS
}
