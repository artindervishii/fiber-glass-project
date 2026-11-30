package com.fiberglassaa.corrections;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.corrections.api.CorrectionStatus;
import com.fiberglassaa.corrections.api.CreateTimeCorrectionRequest;
import com.fiberglassaa.corrections.api.TimeCorrectionPreviewResponse;
import com.fiberglassaa.corrections.api.TimeCorrectionResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me/time-corrections")
@Tag(name = "Time corrections", description = "Own time correction requests.")
public class MyTimeCorrectionController {

    private final TimeCorrectionService corrections;

    MyTimeCorrectionController(TimeCorrectionService corrections) {
        this.corrections = corrections;
    }

    @GetMapping
    @Operation(summary = "List my correction requests", description = "Newest first.")
    public PageResponse<TimeCorrectionResponse> listMyTimeCorrections(
            @RequestParam(required = false) @Nullable CorrectionStatus status,
            @ParameterObject Pageable pageable) {
        return corrections.listMine(status, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Submit a correction request", description = "Errors: CORRECTION_INVALID, VALIDATION_FAILED.")
    public TimeCorrectionResponse createMyTimeCorrection(@Valid @RequestBody CreateTimeCorrectionRequest request) {
        return corrections.create(request);
    }

    @PostMapping("/preview")
    @Operation(summary = "Preview a correction request",
            description = "The day's worked minutes now and if approved, from the same calculation as the approval. "
                    + "Stores nothing. Same errors as submitting: CORRECTION_INVALID, VALIDATION_FAILED, CONFLICT.")
    public TimeCorrectionPreviewResponse previewMyTimeCorrection(@Valid @RequestBody CreateTimeCorrectionRequest request) {
        return corrections.preview(request);
    }

    @GetMapping("/{correctionId}")
    @Operation(summary = "Get one of my correction requests")
    public TimeCorrectionResponse getMyTimeCorrection(@PathVariable UUID correctionId) {
        return corrections.getMine(correctionId);
    }

    @PostMapping("/{correctionId}/cancel")
    @Operation(summary = "Cancel a pending correction request", description = "CORRECTION_NOT_PENDING once decided.")
    public TimeCorrectionResponse cancelMyTimeCorrection(@PathVariable UUID correctionId) {
        return corrections.cancelMine(correctionId);
    }
}
