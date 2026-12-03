package com.fiberglassaa.audit;

import com.fiberglassaa.audit.api.ActivityEntryResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/employees/{employeeId}/activity")
@Tag(name = "Audit")
public class EmployeeActivityController {

    private final AuditQueryService audit;

    public EmployeeActivityController(AuditQueryService audit) {
        this.audit = audit;
    }

    @GetMapping
    @Operation(summary = "An employee's activity feed",
            description = "Audited changes about the employee, newest first. Needs employees.read for the employee; "
                    + "accesses to medical documents only with documents.medical.read for them; details only with "
                    + "audit.read.")
    public PageResponse<ActivityEntryResponse> listEmployeeActivity(
            @PathVariable UUID employeeId,
            @RequestParam(required = false) @Nullable Instant from,
            @RequestParam(required = false) @Nullable Instant to,
            @ParameterObject Pageable pageable) {
        return audit.activity(employeeId, from, to, pageable);
    }
}
