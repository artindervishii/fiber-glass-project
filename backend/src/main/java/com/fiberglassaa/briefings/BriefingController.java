package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingAttachmentResponse;
import com.fiberglassaa.briefings.api.BriefingDetailResponse;
import com.fiberglassaa.briefings.api.BriefingDueDateRequest;
import com.fiberglassaa.briefings.api.BriefingRecipientResponse;
import com.fiberglassaa.briefings.api.BriefingRecipientStatus;
import com.fiberglassaa.briefings.api.BriefingRecipientsRequest;
import com.fiberglassaa.briefings.api.BriefingRemindResponse;
import com.fiberglassaa.briefings.api.BriefingRequest;
import com.fiberglassaa.briefings.api.BriefingStatus;
import com.fiberglassaa.briefings.api.BriefingSummaryResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.reports.TableExports;
import com.fiberglassaa.reports.api.ReportFormat;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping(ApiPaths.V1 + "/briefings")
@Tag(name = "Safety briefings", description = "Yearly safety instruction (§ 12 ArbSchG, DGUV Vorschrift 1) with a "
        + "contact person, comprehension questions and a confirmation per employee. briefings.manage writes, publishes "
        + "and exports; briefings.read (team, all) sees who confirmed.")
public class BriefingController {

    private final BriefingService briefings;
    private final TableExports exports;

    BriefingController(BriefingService briefings, TableExports exports) {
        this.briefings = briefings;
        this.exports = exports;
    }

    @GetMapping
    @Operation(summary = "List safety briefings",
            description = "Managers see every status; readers published and archived briefings that reach someone in "
                    + "their scope, with counts for that scope. Filters: status, q (title), overdueOnly (published, "
                    + "past due, someone pending). Sort: updatedAt (default, newest first), dueOn, publishedAt, title, "
                    + "createdAt.")
    public PageResponse<BriefingSummaryResponse> listBriefings(
            @RequestParam(required = false) @Nullable BriefingStatus status,
            @RequestParam(required = false) @Nullable @Size(max = 100) String q,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            @ParameterObject Pageable pageable) {
        return briefings.list(status, q, overdueOnly, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a briefing (draft)",
            description = "briefings.manage. The contact needs an employeeId or a name (VALIDATION_FAILED "
                    + "contactPerson). Each question marks its correct option by correctOptionId or "
                    + "correctOptionIndex; the server assigns IDs.")
    public BriefingDetailResponse createBriefing(@Valid @RequestBody BriefingRequest request) {
        return briefings.create(request);
    }

    @PostMapping(path = "/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Upload a PDF for a briefing",
            description = "briefings.manage. Part `file`: PDF only, at most 10 MB (DOCUMENT_TYPE_NOT_ALLOWED, "
                    + "DOCUMENT_TOO_LARGE). Pass the documentId as attachmentDocumentId.")
    public BriefingAttachmentResponse uploadBriefingAttachment(@RequestPart("file") MultipartFile file) {
        return briefings.uploadAttachment(file);
    }

    @GetMapping("/{briefingId}")
    @Operation(summary = "Get a briefing",
            description = "Questions carry correctOptionId only for briefings.manage. NOT_FOUND for readers when it is "
                    + "a draft or reaches nobody in their scope.")
    public BriefingDetailResponse getBriefing(@PathVariable UUID briefingId) {
        return briefings.get(briefingId);
    }

    @PutMapping("/{briefingId}")
    @Operation(summary = "Edit a draft",
            description = "briefings.manage; version required. CONFLICT once published or when the version is outdated.")
    public BriefingDetailResponse updateBriefing(@PathVariable UUID briefingId,
                                                 @Valid @RequestBody BriefingRequest request) {
        return briefings.update(briefingId, request);
    }

    @PutMapping("/{briefingId}/due-date")
    @Operation(summary = "Move the due date of a published briefing",
            description = "briefings.manage. Not in the past (VALIDATION_FAILED dueOn). CONFLICT unless published or "
                    + "when the version is outdated. The date-based reminders come again for the new date.")
    public BriefingDetailResponse changeBriefingDueDate(@PathVariable UUID briefingId,
                                                        @Valid @RequestBody BriefingDueDateRequest request) {
        return briefings.changeDueDate(briefingId, request);
    }

    @PostMapping("/{briefingId}/publish")
    @Operation(summary = "Publish a draft",
            description = "briefings.manage. The audience's active employees become recipients and are notified "
                    + "(generic push). VALIDATION_FAILED audience when that is nobody, dueOn when it has passed; "
                    + "CONFLICT unless it is a draft.")
    public BriefingDetailResponse publishBriefing(@PathVariable UUID briefingId) {
        return briefings.publish(briefingId);
    }

    @PostMapping("/{briefingId}/recipients")
    @Operation(summary = "Add recipients to a published briefing",
            description = "briefings.manage. Active employees only (VALIDATION_FAILED employeeIds); people already "
                    + "listed are skipped; new ones are notified. CONFLICT unless published.")
    public BriefingDetailResponse addBriefingRecipients(@PathVariable UUID briefingId,
                                                        @Valid @RequestBody BriefingRecipientsRequest request) {
        return briefings.addRecipients(briefingId, request);
    }

    @PostMapping("/{briefingId}/archive")
    @Operation(summary = "Archive a briefing",
            description = "briefings.manage. Closes a draft or published briefing; nobody can confirm it any more.")
    public BriefingDetailResponse archiveBriefing(@PathVariable UUID briefingId) {
        return briefings.archive(briefingId);
    }

    @PostMapping("/{briefingId}/remind")
    @Operation(summary = "Remind pending recipients now",
            description = "briefings.manage. At most once an hour per briefing (CONFLICT otherwise); CONFLICT unless "
                    + "published.")
    public BriefingRemindResponse remindBriefingRecipients(@PathVariable UUID briefingId) {
        return briefings.remind(briefingId);
    }

    @PostMapping("/{briefingId}/duplicate")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Copy a briefing as a new draft",
            description = "briefings.manage. Same content, contact, audience, questions and attachment, for a manual "
                    + "new round.")
    public BriefingDetailResponse duplicateBriefing(@PathVariable UUID briefingId) {
        return briefings.duplicate(briefingId);
    }

    @GetMapping("/{briefingId}/recipients")
    @Operation(summary = "Recipients and their confirmations",
            description = "In the caller's scope. Filters: status, teamId (current members), overdueOnly, q (name or "
                    + "number). Sort: employee (default), status, confirmedAt.")
    public PageResponse<BriefingRecipientResponse> listBriefingRecipients(
            @PathVariable UUID briefingId,
            @RequestParam(required = false) @Nullable BriefingRecipientStatus status,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            @RequestParam(required = false) @Nullable @Size(max = 100) String q,
            @ParameterObject Pageable pageable) {
        return briefings.recipients(briefingId, status, teamId, overdueOnly, q, pageable);
    }

    @GetMapping("/{briefingId}/attachment")
    @Operation(summary = "Download the briefing's PDF",
            description = "Managers and readers who see the briefing. NOT_FOUND without an attachment. Audited.",
            responses = @ApiResponse(responseCode = "200", description = "The PDF",
                    content = @Content(mediaType = "application/pdf", schema = @Schema(type = "string", format = "binary"))))
    public ResponseEntity<Resource> getBriefingAttachment(@PathVariable UUID briefingId) {
        return BriefingDownloads.of(briefings.attachment(briefingId));
    }

    @GetMapping("/{briefingId}/proof")
    @Operation(summary = "Download the proof of instruction",
            description = "PDF (default; company name and logo, title, content version, contact person, due date) "
                    + "or CSV: per recipient name, number, team, status, confirmation time in the employee's time "
                    + "zone, attempts. Managers get every recipient, team readers their teams'. CONFLICT for a "
                    + "draft; VALIDATION_FAILED format INVALID for XLSX. Audited.")
    @ApiResponse(responseCode = "200", content = {
            @Content(mediaType = "application/pdf", schema = @Schema(type = "string", format = "binary")),
            @Content(mediaType = "text/csv", schema = @Schema(type = "string"))})
    public void getBriefingProof(@PathVariable UUID briefingId,
                                 @Parameter(schema = @Schema(type = "string", allowableValues = {"PDF", "CSV"},
                                         defaultValue = "PDF"))
                                 @RequestParam(defaultValue = "PDF") ReportFormat format,
                                 HttpServletResponse response) throws IOException {
        exports.send(briefings.proof(briefingId, format), response);
    }
}
