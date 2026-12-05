package com.fiberglassaa.sitereports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.sitereports.api.ActivitySuggestionsResponse;
import com.fiberglassaa.sitereports.api.SiteReportCreateRequest;
import com.fiberglassaa.sitereports.api.SiteReportPhotoResponse;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportSummaryResponse;
import com.fiberglassaa.sitereports.api.SiteReportUpdateRequest;
import com.fiberglassaa.sitereports.api.SiteReportVersionRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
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
@RequestMapping(ApiPaths.V1 + "/me/site-reports")
@Tag(name = "Daily site reports (app)",
        description = "sitereports.write; job sites assigned to the caller (today or on the report's day).")
public class MySiteReportController {

    private final MySiteReportService reports;

    public MySiteReportController(MySiteReportService reports) {
        this.reports = reports;
    }

    @GetMapping
    @Operation(summary = "Reports of my job sites", description = "Reports of the job sites assigned to me today and "
            + "the reports I wrote, newest day first.")
    public PageResponse<SiteReportSummaryResponse> listMySiteReports(
            @RequestParam(required = false) @Nullable UUID jobSiteId,
            @RequestParam(required = false) @Nullable LocalDate from,
            @RequestParam(required = false) @Nullable LocalDate to,
            @ParameterObject Pageable pageable) {
        return reports.list(jobSiteId, from, to, pageable);
    }

    @PostMapping
    @Operation(summary = "Start the report of a job site and day",
            description = "201 with a new DRAFT, or 200 with the report that exists for that job site and day (any "
                    + "status). Date: today or up to 7 days back (VALIDATION_FAILED date). FORBIDDEN when the job "
                    + "site isn't assigned to me.",
            responses = {
                    @ApiResponse(responseCode = "201", description = "Created"),
                    @ApiResponse(responseCode = "200", description = "The existing report")})
    public ResponseEntity<SiteReportResponse> createMySiteReport(@Valid @RequestBody SiteReportCreateRequest request) {
        MySiteReportService.Created result = reports.create(request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.report());
    }

    @GetMapping("/activity-suggestions")
    @Operation(summary = "Activities used on the job site's project", description = "Most used first, at most 20.")
    public ActivitySuggestionsResponse listActivitySuggestions(@RequestParam UUID jobSiteId) {
        return reports.activitySuggestions(jobSiteId);
    }

    @GetMapping("/{reportId}")
    @Operation(summary = "Read a report", description = "With the crew and hours from attendance.")
    public SiteReportResponse getMySiteReport(@PathVariable UUID reportId) {
        return reports.get(reportId);
    }

    @PutMapping("/{reportId}")
    @Operation(summary = "Save a draft", description = "DRAFT only (CONFLICT once submitted or on a stale version).")
    public SiteReportResponse updateMySiteReport(@PathVariable UUID reportId,
                                                 @Valid @RequestBody SiteReportUpdateRequest request) {
        return reports.update(reportId, request);
    }

    @PostMapping("/{reportId}/submit")
    @Operation(summary = "Submit a report", description = "Needs workPerformed and weather.condition "
            + "(VALIDATION_FAILED, code REQUIRED).")
    public SiteReportResponse submitMySiteReport(@PathVariable UUID reportId,
                                                 @Valid @RequestBody SiteReportVersionRequest request) {
        return reports.submit(reportId, request.version());
    }

    @PostMapping(path = "/{reportId}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a photo", description = "DRAFT only. Part `file`: JPEG, PNG or HEIC, at most 10 MB; "
            + "optional form field `caption` (at most 200 characters). At most 12 photos (VALIDATION_FAILED photos "
            + "TOO_MANY). JPEG and PNG are turned upright, scaled to 2048 px and stored without metadata.")
    public SiteReportPhotoResponse addMySiteReportPhoto(@PathVariable UUID reportId,
                                                        @RequestPart("file") MultipartFile file,
                                                        @RequestParam(required = false) @Nullable String caption) {
        return reports.addPhoto(reportId, file, caption);
    }

    @DeleteMapping("/{reportId}/photos/{photoId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a photo", description = "DRAFT only.")
    public void deleteMySiteReportPhoto(@PathVariable UUID reportId, @PathVariable UUID photoId) {
        reports.deletePhoto(reportId, photoId);
    }

    @GetMapping("/{reportId}/photos/{photoId}/content")
    @Operation(summary = "A photo's image",
            responses = @ApiResponse(responseCode = "200", description = "The image",
                    content = @Content(mediaType = "image/*", schema = @Schema(type = "string", format = "binary"))))
    public ResponseEntity<Resource> getMySiteReportPhoto(@PathVariable UUID reportId, @PathVariable UUID photoId) {
        return SitePhotoDownloads.of(reports.photo(reportId, photoId));
    }
}
