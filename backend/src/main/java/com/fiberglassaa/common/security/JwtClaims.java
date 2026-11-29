package com.fiberglassaa.common.security;

/** Claim names of the access token. {@code sub} is the user ID. */
public final class JwtClaims {

    public static final String EMPLOYEE_ID = "emp";
    public static final String ROLES = "roles";

    private JwtClaims() {
    }
}
