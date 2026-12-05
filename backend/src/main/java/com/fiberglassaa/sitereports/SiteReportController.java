package com.fiberglassaa.sitereports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.sitereports.api.SiteReportCoverageResponse;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportStatus;
import com.fiberglassaa.sitereports.api.SiteReportSummaryResponse;
import com.fiberglassaa.sitereports.api.SiteReportVersionRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Pageable;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/site-reports")
@Tag(name = "Daily site reports", description = "sitereports.read; reopening needs sitereports.manage.")
public class SiteReportController {

    private final SiteReportService reports;

    public SiteReportController(SiteReportService reports) {
        this.reports = reports;
    }

    @GetMapping
    @Operation(summary = "List site reports", description = "q searches the texts and job site names. "
            + "Sort: date (default, newest first), status, submittedAt.")
    public PageResponse<SiteReportSummaryResponse> listSiteReports(
            @RequestParam(required = false) @Nullable UUID projectId,
            @RequestParam(required = false) @Nullable UUID jobSiteId,
            @RequestParam(required = false) @Nullable LocalDate from,
            @RequestParam(required = false) @Nullable LocalDate to,
            @RequestParam(required = false) @Nullable SiteReportStatus status,
            @RequestParam(required = false) @Nullable Boolean hasObstructions,
            @RequestParam(required = false) @Nullable Boolean hasIncidents,
            @RequestParam(required = false) @Nullable String q,
            @ParameterObject Pageable pageable) {
        return reports.list(new SiteReportService.ListQuery(projectId, jobSiteId, from, to, status, hasObstructions,
                hasIncidents, q), pageable);
    }

    @GetMapping("/coverage")
    @Operation(summary = "Which job sites have a report per day",
            description = "Job sites with crew or a report in the range, every day of it (at most 31 days, else "
                    + "VALIDATION_FAILED to).")
    public SiteReportCoverageResponse getSiteReportCoverage(@RequestParam LocalDate from, @RequestParam LocalDate to,
                                                            @RequestParam(required = false) @Nullable UUID projectId) {
        return reports.coverage(from, to, projectId);
    }

    @GetMapping("/{reportId}")
    @Operation(summary = "Read a site report")
    public SiteReportResponse getSiteReport(@PathVariable UUID reportId) {
        return reports.get(reportId);
    }

    @GetMapping("/{reportId}/pdf")
    @Operation(summary = "Download a site report as PDF",
            description = "sitereports.read. Company name and logo, job site, date, weather, crew with hours, work, "
                    + "quantities, obstructions, incidents and photo thumbnails (HEIC photos by caption only). Times in "
                    + "the company time zone. Audited as an export.",
            responses = @ApiResponse(responseCode = "200", description = "The PDF",
                    content = @Content(mediaType = "application/pdf",
                            schema = @Schema(type = "string", format = "binary"))))
    public void getSiteReportPdf(@PathVariable UUID reportId, HttpServletResponse response) throws IOException {
        SiteReportService.PdfFile pdf = reports.pdf(reportId);
        response.setContentType(MediaType.APPLICATION_PDF_VALUE);
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(pdf.fileName(), StandardCharsets.UTF_8).build().toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        pdf.body().writeTo(response.getOutputStream());
    }

    @PostMapping("/{reportId}/reopen")
    @Operation(summary = "Reopen a submitted report", description = "sitereports.manage. DRAFT again; audited; the "
            + "author is not notified. CONFLICT when it isn't submitted or on a stale version.")
    public SiteReportResponse reopenSiteReport(@PathVariable UUID reportId,
                                               @Valid @RequestBody SiteReportVersionRequest request) {
        return reports.reopen(reportId, request.version());
    }

    @GetMapping("/{reportId}/photos/{photoId}/content")
    @Operation(summary = "A photo's image",
            responses = @ApiResponse(responseCode = "200", description = "The image",
                    content = @Content(mediaType = "image/*", schema = @Schema(type = "string", format = "binary"))))
    public ResponseEntity<Resource> getSiteReportPhoto(@PathVariable UUID reportId, @PathVariable UUID photoId) {
        return SitePhotoDownloads.of(reports.photo(reportId, photoId));
    }
}
