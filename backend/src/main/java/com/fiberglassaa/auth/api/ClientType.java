package com.fiberglassaa.auth.api;

/** The kind of client a session belongs to; it decides the token lifetimes. */
public enum ClientType {
    /** The employee app (default): long-lived refresh tokens in secure device storage. */
    MOBILE,
    /** A browser session through the dashboard server: shorter lifetimes, see {@code app.auth.web}. */
    WEB
}
