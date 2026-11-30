package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.timesheet.TimesheetSummaryFilter;
import com.fiberglassaa.timesheet.TimesheetSummaryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/reports")
@Tag(name = "Reports", description = "CSV exports for the dashboard: UTF-8 with BOM, ';' separated, decimal comma, "
        + "CRLF, dates YYYY-MM-DD, times as local 'YYYY-MM-DD HH:mm' with a timeZone column, durations in minutes. "
        + "Text cells starting with = + - @ get a leading apostrophe. Every export is audited (REPORT_EXPORTED).")
public class ReportController {

    private static final String CSV = "text/csv";

    private final ReportService reports;

    ReportController(ReportService reports) {
        this.reports = reports;
    }

    @GetMapping("/timesheets.csv")
    @Operation(summary = "Export the hours summary as CSV",
            description = "Same rows, filters and checks as GET /timesheets/summary (timesheets.read team/all, period "
                    + "up to " + TimesheetSummaryService.MAX_PERIOD_DAYS + " days), all pages.")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = CSV, schema = @Schema(type = "string")))
    public void exportTimesheetsCsv(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable String search,
            @RequestParam(required = false) @Nullable Boolean active,
            HttpServletResponse response) throws IOException {
        send(reports.timesheets(new TimesheetSummaryFilter(from, to, teamId, employeeId, search, active)), response);
    }

    @GetMapping("/attendance.csv")
    @Operation(summary = "Export work sessions as CSV",
            description = "One row per session of the employees GET /timesheets/summary lists for the same filters "
                    + "(timesheets.read team/all), with the day view's minutes and flags. Start/stop locations only for "
                    + "employees whose attendance the caller may read (attendance.read); empty otherwise.")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = CSV, schema = @Schema(type = "string")))
    public void exportAttendanceCsv(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable String search,
            @RequestParam(required = false) @Nullable Boolean active,
            HttpServletResponse response) throws IOException {
        send(reports.attendance(new TimesheetSummaryFilter(from, to, teamId, employeeId, search, active)), response);
    }

    @GetMapping("/leave.csv")
    @Operation(summary = "Export leave requests as CSV",
            description = "Same filters and scope as GET /leave-requests; needs leave.read team/all. No notes, "
                    + "responses or documents.")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = CSV, schema = @Schema(type = "string")))
    public void exportLeaveCsv(
            @RequestParam(required = false) @Nullable LeaveRequestStatus status,
            @RequestParam(required = false) @Nullable LeaveType type,
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable UUID teamId,
            @Parameter(description = "Requests ending on or after this date.")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate from,
            @Parameter(description = "Requests starting on or before this date.")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate to,
            HttpServletResponse response) throws IOException {
        send(reports.leave(new LeaveExportFilter(status, type, employeeId, teamId, from, to)), response);
    }

    /** Headers first, then rows as they are produced; every check has already passed. */
    private static void send(ReportService.CsvExport export, HttpServletResponse response) throws IOException {
        response.setContentType(CSV + ";charset=UTF-8");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(export.fileName(), StandardCharsets.UTF_8).build().toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        CsvWriter csv = new CsvWriter(response.getOutputStream());
        export.body().writeTo(csv);
        csv.flush();
    }
}
