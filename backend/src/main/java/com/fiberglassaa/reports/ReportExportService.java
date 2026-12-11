package com.fiberglassaa.reports;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.reports.api.ReportApprovalWeeks;
import com.fiberglassaa.reports.api.ReportApprovalWeeksRequest;
import com.fiberglassaa.reports.api.ReportDefinitionResponse;
import com.fiberglassaa.reports.api.ReportExportRequest;
import com.fiberglassaa.reports.api.ReportExportResponse;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.reports.api.ReportPreviewRequest;
import com.fiberglassaa.reports.api.ReportPreviewResponse;
import com.fiberglassaa.reports.api.ReportSummary;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Report catalog, previews and the signed-in user's exports. An export is checked when it is started (and audited
 * as REPORT_EXPORTED), generated in the background by {@link ReportExportWorker}, and every download of its file is
 * audited (REPORT_DOWNLOADED). Users only ever see their own exports.
 */
@Service
class ReportExportService {

    private static final Logger log = LoggerFactory.getLogger(ReportExportService.class);
    private static final Set<String> SORTABLE = Set.of("createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "createdAt");
    static final TypeReference<List<String>> COLUMN_LIST = new TypeReference<>() {
    };

    /** A file ready to stream to its owner. */
    record Download(Path path, String fileName, String contentType, long sizeBytes) {
    }

    private final ReportRunner runner;
    private final ReportExportRepository exports;
    private final ReportExportWorker worker;
    private final ReportStorage storage;
    private final ReportProperties properties;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final JsonMapper json;
    private final Clock clock;

    ReportExportService(ReportRunner runner, ReportExportRepository exports, ReportExportWorker worker,
                        ReportStorage storage, ReportProperties properties, AccessScope accessScope,
                        AuditService audit, JsonMapper json, Clock clock) {
        this.runner = runner;
        this.exports = exports;
        this.worker = worker;
        this.storage = storage;
        this.properties = properties;
        this.accessScope = accessScope;
        this.audit = audit;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ReportDefinitionResponse> definitions() {
        Map<ReportKey, Instant> lastExports = new EnumMap<>(ReportKey.class);
        for (Object[] last : exports.lastExports(accessScope.currentUserId())) {
            lastExports.put((ReportKey) last[0], (Instant) last[1]);
        }
        return Arrays.stream(ReportKey.values())
                .filter(runner::canRun)
                .map(key -> ReportCatalog.definition(key, lastExports.get(key)))
                .toList();
    }

    /**
     * The first rows with the files' figures (chosen columns included; totals rows are added to files only), and the
     * summary of the whole report for the preview's tiles, so the report runs in full. Codes and dates stay as data:
     * the dashboard writes them in its language, as files do in theirs. Not audited: nothing leaves the dashboard.
     */
    ReportPreviewResponse preview(ReportPreviewRequest request) {
        List<String> columns = ReportLayout.validColumns(request.report(), request.columns());
        PreparedReport full = runner.prepare(request.report(), request.parameters());
        ReportSummaryAccumulator summary = new ReportSummaryAccumulator(full.columns());
        PreparedReport counted = new PreparedReport(full.key(), full.baseName(), full.columns(), full.totalRows(),
                sink -> full.body().writeTo(new ReportRowSink() {
                    @Override
                    public void row(List<?> cells) throws IOException {
                        summary.accept(cells);
                        sink.row(cells);
                    }

                    @Override
                    public void group(String label) throws IOException {
                        sink.group(label);
                    }

                    @Override
                    public void endGroups() throws IOException {
                        sink.endGroups();
                    }

                    @Override
                    public void flush() throws IOException {
                        sink.flush();
                    }
                }));
        PreparedReport report = ReportLayout.apply(counted, columns, false);
        int limit = ReportCatalog.PREVIEW_ROW_LIMIT;
        List<List<@Nullable Object>> rows = new ArrayList<>();
        try {
            report.body().writeTo(cells -> {
                if (rows.size() < limit) {
                    rows.add(new ArrayList<>(cells));
                }
            });
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
        ReportSummary totals = summary.result();
        return new ReportPreviewResponse(report.key(), report.columns(), rows, totals.rows() > rows.size(),
                totals.rows(), totals, runner.approvalWeeks(request.report(), request.parameters()).orElse(null));
    }

    /** The configure screen's week notice, without running the report. */
    ReportApprovalWeeks approvalWeeks(ReportApprovalWeeksRequest request) {
        return runner.approvalWeeks(request.report(), request.parameters()).orElseThrow(
                () -> ApiException.invalidField("report", FieldErrorCode.NOT_ALLOWED));
    }

    @Transactional
    public ReportExportResponse start(ReportExportRequest request) {
        UUID userId = accessScope.currentUserId();
        ReportParameters parameters = request.parameters();
        List<String> columns = ReportLayout.validColumns(request.report(), request.columns());
        PreparedReport report = runner.prepare(request.report(), parameters);
        Instant now = clock.instant();
        ReportExport export = exports.saveAndFlush(new ReportExport(userId, report.key(), request.format(),
                StoredParameters.write(json, parameters, request.language()),
                columns == null ? null : json.writeValueAsString(columns),
                Boolean.TRUE.equals(request.includeTotals()), now, now.plus(properties.retention())));
        audit.recordAccess("REPORT_EXPORTED", "REPORT_EXPORT", export.getId(), parameters.employeeId(),
                details(export, parameters));
        worker.submitAfterCommit(export.getId());
        return toResponse(export);
    }

    /**
     * Queues one run of a schedule as an export owned by the schedule's owner, in the caller's transaction (the
     * schedule runner's). The worker checks the owner's current access when it generates the file, and writes it in
     * the owner's saved language (else the company's). Audited as REPORT_EXPORTED with the schedule.
     */
    UUID queueScheduled(ReportSchedule schedule, ReportParameters parameters, Instant now) {
        ReportExport export = exports.saveAndFlush(new ReportExport(schedule.getUserId(), schedule.getReport(),
                schedule.getFormat(), json.writeValueAsString(parameters), schedule.getColumns(),
                schedule.isIncludeTotals(), schedule.getId(), now, now.plus(properties.retention())));
        Map<String, Object> details = details(export, parameters);
        details.put("scheduleId", schedule.getId().toString());
        details.put("ownerUserId", schedule.getUserId().toString());
        audit.recordAccess("REPORT_EXPORTED", "REPORT_EXPORT", export.getId(), parameters.employeeId(), details);
        worker.submitAfterCommit(export.getId());
        return export.getId();
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportExportResponse> list(@Nullable ReportKey report, @Nullable String search,
                                                   Pageable pageable) {
        Pageable sorted = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        String term = Search.containsPattern(search);
        // Exports started in the same instant keep the order they were started in (IDs are time-ordered).
        Page<ReportExport> page = exports.search(accessScope.currentUserId(), report, term, PageRequest.of(
                sorted.getPageNumber(), sorted.getPageSize(), sorted.getSort().and(Sort.by(Sort.Direction.DESC, "id"))));
        return PageResponse.of(page, this::toResponse);
    }

    /** QUEUED or RUNNING only (CONFLICT otherwise); a running export stops at its next page of rows. Audited. */
    @Transactional
    public ReportExportResponse cancel(UUID exportId) {
        ReportExport export = loadOwn(exportId);
        if (exports.cancel(export.getId(), clock.instant()) == 0) {
            throw ApiException.conflict("Only a queued or running export can be cancelled.");
        }
        audit.record("REPORT_EXPORT_CANCELLED", "REPORT_EXPORT", export.getId(), null,
                Map.of("report", export.getReport().name(), "format", export.getFormat().name()));
        return toResponse(loadOwn(exportId));
    }

    @Transactional(readOnly = true)
    public ReportExportResponse get(UUID exportId) {
        return toResponse(loadOwn(exportId));
    }

    /** READY only: CONFLICT while queued or running, NOT_FOUND once failed, expired or gone. Audited. */
    @Transactional
    public Download download(UUID exportId) {
        ReportExport export = loadOwn(exportId);
        switch (export.getStatus()) {
            case QUEUED, RUNNING -> throw ApiException.conflict("The export is still being generated.");
            case FAILED, EXPIRED, CANCELLED -> throw ApiException.notFound("The export has no file.");
            case READY -> {
            }
        }
        Path file = storage.file(export.getId(), export.getFormat());
        if (!Files.isRegularFile(file)) {
            log.warn("File of report export {} is missing from storage", export.getId());
            throw ApiException.notFound("The export has no file.");
        }
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("report", export.getReport().name());
        details.put("format", export.getFormat().name());
        audit.recordAccess("REPORT_DOWNLOADED", "REPORT_EXPORT", export.getId(), null, details);
        return new Download(file, Objects.requireNonNull(export.getFileName()),
                ReportCatalog.contentType(export.getFormat()), Objects.requireNonNull(export.getSizeBytes()));
    }

    @Transactional
    public void delete(UUID exportId) {
        ReportExport export = loadOwn(exportId);
        try {
            storage.delete(export.getId(), export.getFormat());
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
        exports.delete(export);
        audit.record("REPORT_EXPORT_DELETED", "REPORT_EXPORT", export.getId(), null,
                Map.of("report", export.getReport().name(), "format", export.getFormat().name()));
    }

    private ReportExport loadOwn(UUID exportId) {
        return exports.findByIdAndUserId(exportId, accessScope.currentUserId())
                .orElseThrow(() -> ApiException.notFound("Export not found."));
    }

    private ReportExportResponse toResponse(ReportExport export) {
        return new ReportExportResponse(export.getId(), export.getReport(), export.getFormat(), export.getStatus(),
                StoredParameters.parameters(json, export.getParameters()), export.getCreatedAt(),
                export.getStartedAt(), export.getCompletedAt(), export.getExpiresAt(), export.getFileName(),
                export.getSizeBytes(), export.getRowCount(), export.getFailureCode(), columns(export),
                export.isIncludeTotals(), export.getRowsWritten(), export.getExpectedRows(), export.getScheduleId());
    }

    private @Nullable List<String> columns(ReportExport export) {
        return export.getColumns() == null ? null : json.readValue(export.getColumns(), COLUMN_LIST);
    }

    /** Which report, filters and language, never the search text itself. */
    private Map<String, Object> details(ReportExport export, ReportParameters parameters) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("report", export.getReport().name());
        details.put("format", export.getFormat().name());
        putIfPresent(details, "from", parameters.from());
        putIfPresent(details, "to", parameters.to());
        putIfPresent(details, "year", parameters.year());
        putIfPresent(details, "teamId", parameters.teamId());
        putIfPresent(details, "active", parameters.active());
        putIfPresent(details, "leaveStatus", parameters.leaveStatus());
        putIfPresent(details, "leaveType", parameters.leaveType());
        putIfPresent(details, "projectId", parameters.projectId());
        putIfPresent(details, "approval", parameters.approval());
        putIfPresent(details, "search", parameters.search() == null || parameters.search().isBlank() ? null : true);
        putIfPresent(details, "language", StoredParameters.language(json, export.getParameters()));
        if (export.getColumns() != null) {
            details.put("columns", export.getColumns());
        }
        if (export.isIncludeTotals()) {
            details.put("includeTotals", "true");
        }
        return details;
    }

    private static void putIfPresent(Map<String, Object> details, String key, @Nullable Object value) {
        if (value != null) {
            details.put(key, value.toString());
        }
    }
}
