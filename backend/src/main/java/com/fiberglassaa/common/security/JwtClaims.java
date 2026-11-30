package com.fiberglassaa.common.security;

/** Claim names of the access token. {@code sub} is the user ID. */
public final class JwtClaims {

    public static final String EMPLOYEE_ID = "emp";
    public static final String ROLES = "roles";
    /** Refresh-token family (one login on one device); lets a password change keep the current session. */
    public static final String SESSION_ID = "sid";
    /** Present and true while the user must change their password. */
    public static final String PASSWORD_CHANGE_REQUIRED = "pcr";

    private JwtClaims() {
    }
}
