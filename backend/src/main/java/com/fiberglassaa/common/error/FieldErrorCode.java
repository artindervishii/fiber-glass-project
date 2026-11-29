package com.fiberglassaa.common.error;

/** Per-field validation codes inside {@code fieldErrors}; the app maps them to localized text. */
public enum FieldErrorCode {
    REQUIRED,
    INVALID_FORMAT,
    TOO_SHORT,
    TOO_LONG,
    TOO_SMALL,
    TOO_LARGE,
    NOT_ALLOWED,
    INVALID
}
