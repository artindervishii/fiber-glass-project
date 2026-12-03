package com.fiberglassaa.identity.api;

/** How a new employee gets their first password. */
public enum OnboardingMethod {
    /** The response carries a one-time password to hand over; it must be changed at first sign-in. */
    ONE_TIME_PASSWORD,
    /** An email with a set-password link goes to the employee's email address. */
    INVITATION
}
