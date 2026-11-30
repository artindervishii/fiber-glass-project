package com.fiberglassaa.corrections;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.corrections.api.ApproveTimeCorrectionRequest;
import com.fiberglassaa.corrections.api.CorrectionStatus;
import com.fiberglassaa.corrections.api.RejectTimeCorrectionRequest;
import com.fiberglassaa.corrections.api.TimeCorrectionResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/time-corrections")
@Tag(name = "Time correction review", description = "Review queue for supervisors and HR (corrections.read.*, corrections.approve.*).")
public class TimeCorrectionReviewController {

    private final TimeCorrectionService corrections;

    TimeCorrectionReviewController(TimeCorrectionService corrections) {
        this.corrections = corrections;
    }

    @GetMapping
    @Operation(summary = "List correction requests", description = "Scoped to supervised teams unless corrections.read.all.")
    public PageResponse<TimeCorrectionResponse> listTimeCorrections(
            @RequestParam(required = false) @Nullable CorrectionStatus status,
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable UUID teamId,
            @ParameterObject Pageable pageable) {
        return corrections.list(status, employeeId, teamId, pageable);
    }

    @GetMapping("/{correctionId}")
    @Operation(summary = "Get a correction request")
    public TimeCorrectionResponse getTimeCorrection(@PathVariable UUID correctionId) {
        return corrections.get(correctionId);
    }

    @PostMapping("/{correctionId}/approve")
    @Operation(summary = "Approve a correction", description = "Applies the requested values, keeps the original record and notifies the employee.")
    public TimeCorrectionResponse approveTimeCorrection(@PathVariable UUID correctionId,
                                                        @Valid @RequestBody ApproveTimeCorrectionRequest request) {
        return corrections.approve(correctionId, request);
    }

    @PostMapping("/{correctionId}/reject")
    @Operation(summary = "Reject a correction", description = "Optionally with the reviewer's proposed values.")
    public TimeCorrectionResponse rejectTimeCorrection(@PathVariable UUID correctionId,
                                                       @Valid @RequestBody RejectTimeCorrectionRequest request) {
        return corrections.reject(correctionId, request);
    }
}
