package com.fiberglassaa.common.error;

import org.springframework.http.HttpStatus;

/**
 * Stable, machine-readable error codes. The mobile app maps {@code code} to localized text.
 * New codes are added only through the orchestrator (API contract).
 */
public enum ErrorCode {
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "The request is invalid."),
    AUTH_INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "The login or password is wrong."),
    AUTH_ACCOUNT_LOCKED(HttpStatus.LOCKED, "The account is temporarily locked."),
    AUTH_ACCOUNT_DISABLED(HttpStatus.FORBIDDEN, "The account is disabled."),
    AUTH_TOKEN_EXPIRED(HttpStatus.UNAUTHORIZED, "The access token has expired."),
    AUTH_TOKEN_INVALID(HttpStatus.UNAUTHORIZED, "Authentication is required."),
    AUTH_REFRESH_INVALID(HttpStatus.UNAUTHORIZED, "The refresh token is invalid."),
    AUTH_PASSWORD_CHANGE_REQUIRED(HttpStatus.FORBIDDEN, "The password must be changed first."),
    /** The temporary password from an administrator was right but its time is up; an administrator issues a new one. */
    AUTH_TEMPORARY_PASSWORD_EXPIRED(HttpStatus.FORBIDDEN, "The temporary password has expired."),
    /** Dashboard sign-in: the password was right; the second step goes with {@code mfaChallengeToken}. */
    AUTH_MFA_REQUIRED(HttpStatus.FORBIDDEN, "Two-step sign-in is required."),
    /** Dashboard session of an account that must set up two-step sign-in before anything outside /auth works. */
    AUTH_MFA_SETUP_REQUIRED(HttpStatus.FORBIDDEN, "Two-step sign-in must be set up first."),
    AUTH_MFA_INVALID(HttpStatus.UNAUTHORIZED, "The verification code is wrong or the sign-in step has expired."),
    AUTH_RESET_TOKEN_INVALID(HttpStatus.BAD_REQUEST, "The link is invalid, has expired or was already used."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "This operation is not permitted."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "The resource was not found."),
    CONFLICT(HttpStatus.CONFLICT, "The resource was changed or conflicts with existing data."),
    ATTENDANCE_INVALID_TRANSITION(HttpStatus.CONFLICT, "This attendance action is not possible in the current state."),
    ATTENDANCE_SESSION_ALREADY_OPEN(HttpStatus.CONFLICT, "A working session is already open."),
    ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE(HttpStatus.UNPROCESSABLE_CONTENT, "The employee is not assigned to this job site."),
    CORRECTION_INVALID(HttpStatus.UNPROCESSABLE_CONTENT, "The correction request is invalid."),
    CORRECTION_NOT_PENDING(HttpStatus.CONFLICT, "The correction request is no longer pending."),
    LEAVE_INSUFFICIENT_BALANCE(HttpStatus.UNPROCESSABLE_CONTENT, "Not enough leave days are available."),
    LEAVE_OVERLAP(HttpStatus.CONFLICT, "The leave request overlaps another request."),
    LEAVE_INVALID_RANGE(HttpStatus.UNPROCESSABLE_CONTENT, "The leave date range is invalid."),
    LEAVE_NOT_CANCELLABLE(HttpStatus.CONFLICT, "The leave request can no longer be cancelled."),
    DOCUMENT_TOO_LARGE(HttpStatus.CONTENT_TOO_LARGE, "The document is too large."),
    DOCUMENT_TYPE_NOT_ALLOWED(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "This document type is not allowed."),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Try again later."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "An unexpected error occurred.");

    private final HttpStatus status;
    private final String title;

    ErrorCode(HttpStatus status, String title) {
        this.status = status;
        this.title = title;
    }

    public HttpStatus status() {
        return status;
    }

    public String title() {
        return title;
    }

    /** Problem type URI, e.g. {@code urn:fiberglass-aa:problem:validation-failed}. */
    public String typeUri() {
        return "urn:fiberglass-aa:problem:" + name().toLowerCase(java.util.Locale.ROOT).replace('_', '-');
    }
}
