package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Schema(description = "Something the employee should fix, e.g. a missed clock-out (\"Thursday, 26 Nov · started 07:05\").")
public record OpenIssue(OpenIssueType type, LocalDate date, UUID sessionId, Instant startedAt) {
}
