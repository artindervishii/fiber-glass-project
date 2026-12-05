package com.fiberglassaa.sitereports.api;

import jakarta.validation.constraints.NotNull;

/** The version a state change (submit, reopen) applies to. */
public record SiteReportVersionRequest(@NotNull Long version) {
}
