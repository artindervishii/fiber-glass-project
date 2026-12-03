package com.fiberglassaa.common.security;

/** Claim names of the access token. {@code sub} is the user ID. */
public final class JwtClaims {

    public static final String EMPLOYEE_ID = "emp";
    public static final String ROLES = "roles";
    /** Refresh-token family (one login on one device); lets a password change keep the current session. */
    public static final String SESSION_ID = "sid";
    /** Present and true while the user must change their password. */
    public static final String PASSWORD_CHANGE_REQUIRED = "pcr";
    /** Present and true on a dashboard session that must set up two-step sign-in before using the API. */
    public static final String MFA_SETUP_REQUIRED = "msr";
    /** The client the session signed in with: {@code MOBILE} (the employee app) or {@code WEB} (the dashboard). */
    public static final String CLIENT_TYPE = "cty";
    /** {@link #CLIENT_TYPE} of a dashboard session. */
    public static final String CLIENT_TYPE_WEB = "WEB";

    private JwtClaims() {
    }
}
