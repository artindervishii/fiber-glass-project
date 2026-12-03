package com.fiberglassaa.leave;

import java.util.UUID;

/** The sum of one employee's balance adjustments in one year. */
record LeaveAdjustmentSum(UUID employeeId, int year, long days) {
}
