package com.fiberglassaa.common.events;

import java.util.UUID;

/** An employee and their login account were created. */
public record EmployeeAccountCreated(UUID employeeId, UUID userId) {
}
