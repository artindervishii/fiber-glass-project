package com.fiberglassaa.audit;

import com.fiberglassaa.audit.api.AuditEventResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import com.fiberglassaa.common.error.ApiException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/audit-events")
@Tag(name = "Audit", description = "Change history. Requires audit.read.")
public class AuditController {

    private final AuditQueryService audit;

    public AuditController(AuditQueryService audit) {
        this.audit = audit;
    }

    @GetMapping
    @Operation(summary = "Search the audit trail", description = "Newest first.")
    public PageResponse<AuditEventResponse> listAuditEvents(
            @RequestParam(required = false) @Nullable String entityType,
            @RequestParam(required = false) @Nullable UUID entityId,
            @RequestParam(required = false) @Nullable UUID actorUserId,
            @RequestParam(required = false) @Nullable UUID subjectEmployeeId,
            @RequestParam(required = false) @Nullable Instant from,
            @RequestParam(required = false) @Nullable Instant to,
            @ParameterObject Pageable pageable) {
        return audit.search(entityType, entityId, actorUserId, subjectEmployeeId, from, to, pageable);
    }

    @GetMapping("/{auditEventId}")
    @Operation(summary = "Get one audit entry", description = "With actor and subject names and all details.")
    public AuditEventResponse getAuditEvent(@PathVariable UUID auditEventId) {
        throw ApiException.notImplemented();
    }
}
