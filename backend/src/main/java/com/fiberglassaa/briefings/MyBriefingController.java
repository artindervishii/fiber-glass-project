package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingConfirmRequest;
import com.fiberglassaa.briefings.api.BriefingRecipientStatus;
import com.fiberglassaa.briefings.api.MyBriefingDetailResponse;
import com.fiberglassaa.briefings.api.MyBriefingListResponse;
import com.fiberglassaa.common.api.ApiPaths;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me/briefings")
@Tag(name = "Safety briefings")
public class MyBriefingController {

    private final MyBriefingService briefings;

    MyBriefingController(MyBriefingService briefings) {
        this.briefings = briefings;
    }

    @GetMapping
    @Operation(summary = "My safety briefings",
            description = "Published briefings the caller has to confirm or has confirmed (and archived ones they "
                    + "confirmed). Pending first by due date.")
    public MyBriefingListResponse listMyBriefings(
            @RequestParam(required = false) @Nullable BriefingRecipientStatus status) {
        return briefings.list(status);
    }

    @GetMapping("/{briefingId}")
    @Operation(summary = "Read a briefing", description = "Recipients only (NOT_FOUND otherwise). No correct answers.")
    public MyBriefingDetailResponse getMyBriefing(@PathVariable UUID briefingId) {
        return briefings.get(briefingId);
    }

    @PostMapping("/{briefingId}/confirm")
    @Operation(summary = "Confirm a briefing",
            description = "One answer per question (empty without questions). Wrong or missing answers: "
                    + "VALIDATION_FAILED with one fieldError {field: \"answers.<questionId>\", code: INCORRECT} per "
                    + "question; every try counts in attempts. Confirming again returns 200 unchanged. CONFLICT when "
                    + "archived. Audited (BRIEFING_CONFIRMED).")
    public MyBriefingDetailResponse confirmMyBriefing(@PathVariable UUID briefingId,
                                                      @Valid @RequestBody BriefingConfirmRequest request) {
        return briefings.confirm(briefingId, request);
    }

    @GetMapping("/{briefingId}/attachment")
    @Operation(summary = "Download a briefing's PDF",
            description = "Recipients only; NOT_FOUND without an attachment. Audited.",
            responses = @ApiResponse(responseCode = "200", description = "The PDF",
                    content = @Content(mediaType = "application/pdf", schema = @Schema(type = "string", format = "binary"))))
    public ResponseEntity<Resource> getMyBriefingAttachment(@PathVariable UUID briefingId) {
        return BriefingDownloads.of(briefings.attachment(briefingId));
    }
}
