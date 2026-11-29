package com.fiberglassaa.common.web;

import jakarta.servlet.http.HttpServletRequest;
import org.jspecify.annotations.Nullable;
import org.slf4j.MDC;

/** Access to the current request ID set by {@link RequestIdFilter}. */
public final class RequestIds {

    private RequestIds() {
    }

    public static String current(@Nullable HttpServletRequest request) {
        if (request != null && request.getAttribute(RequestIdFilter.MDC_KEY) instanceof String id) {
            return id;
        }
        String fromMdc = MDC.get(RequestIdFilter.MDC_KEY);
        return fromMdc != null ? fromMdc : "none";
    }

    public static @Nullable String currentOrNull() {
        return MDC.get(RequestIdFilter.MDC_KEY);
    }
}
