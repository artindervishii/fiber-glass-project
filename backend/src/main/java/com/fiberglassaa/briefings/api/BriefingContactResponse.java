package com.fiberglassaa.briefings.api;

import com.fiberglassaa.common.api.EmployeeRef;
import org.jspecify.annotations.Nullable;

public record BriefingContactResponse(
        @Nullable EmployeeRef employee,
        @Nullable String name,
        @Nullable String phone) {
}
