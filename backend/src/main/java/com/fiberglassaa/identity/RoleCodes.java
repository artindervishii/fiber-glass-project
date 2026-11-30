package com.fiberglassaa.identity;

import java.util.Set;

/** Codes of the system roles seeded by V2. */
public final class RoleCodes {

    public static final String SUPER_ADMIN = "SUPER_ADMIN";
    public static final String ADMIN = "ADMIN";
    public static final String HR_MANAGER = "HR_MANAGER";
    public static final String SUPERVISOR = "SUPERVISOR";
    public static final String PAYROLL = "PAYROLL";
    public static final String EMPLOYEE = "EMPLOYEE";

    /** Only a SUPER_ADMIN may grant or take away these. */
    public static final Set<String> PRIVILEGED = Set.of(SUPER_ADMIN, ADMIN);

    private RoleCodes() {
    }
}
