package com.fiberglassaa.reports;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.reports.api.ReportDefinitionResponse;
import com.fiberglassaa.reports.api.ReportExportRequest;
import com.fiberglassaa.reports.api.ReportExportResponse;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.reports.api.ReportPreviewRequest;
import com.fiberglassaa.reports.api.ReportPreviewResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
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

    List<ReportDefinitionResponse> definitions() {
        return Arrays.stream(ReportKey.values())
                .filter(runner::canRun)
                .map(ReportCatalog::definition)
                .toList();
    }

    /** The first rows, exactly as the files hold them. Not audited: nothing leaves the dashboard. */
    ReportPreviewResponse preview(ReportPreviewRequest request) {
        PreparedReport report = runner.prepare(request.report(), request.parameters());
        int limit = ReportCatalog.PREVIEW_ROW_LIMIT;
        List<List<@Nullable Object>> rows = new ArrayList<>();
        boolean[] more = {false};
        try {
            report.body().writeTo(new ReportRowSink() {
                @Override
                public void row(List<?> cells) {
                    if (rows.size() < limit) {
                        rows.add(new ArrayList<>(cells));
                    } else {
                        more[0] = true;
                    }
                }

                @Override
                public boolean wantsMore() {
                    return !more[0];
                }
            });
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
        Long total = report.totalRows();
        boolean truncated = more[0] || (total != null && total > rows.size());
        return new ReportPreviewResponse(report.key(), report.columns(), rows, truncated, total);
    }

    @Transactional
    public ReportExportResponse start(ReportExportRequest request) {
        UUID userId = accessScope.currentUserId();
        ReportParameters parameters = request.parameters();
        PreparedReport report = runner.prepare(request.report(), parameters);
        Instant now = clock.instant();
        ReportExport export = exports.saveAndFlush(new ReportExport(userId, report.key(), request.format(),
                json.writeValueAsString(parameters), now, now.plus(properties.retention())));
        audit.recordAccess("REPORT_EXPORTED", "REPORT_EXPORT", export.getId(), parameters.employeeId(),
                details(export, parameters));
        worker.submitAfterCommit(export.getId());
        return toResponse(export);
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportExportResponse> list(Pageable pageable) {
        Pageable sorted = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        // Exports started in the same instant keep the order they were started in (IDs are time-ordered).
        Page<ReportExport> page = exports.findByUserId(accessScope.currentUserId(), PageRequest.of(
                sorted.getPageNumber(), sorted.getPageSize(), sorted.getSort().and(Sort.by(Sort.Direction.DESC, "id"))));
        return PageResponse.of(page, this::toResponse);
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
            case FAILED, EXPIRED -> throw ApiException.notFound("The export has no file.");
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
                json.readValue(export.getParameters(), ReportParameters.class), export.getCreatedAt(),
                export.getStartedAt(), export.getCompletedAt(), export.getExpiresAt(), export.getFileName(),
                export.getSizeBytes(), export.getRowCount(), export.getFailureCode());
    }

    /** Which report and filters, never the search text itself. */
    private static Map<String, Object> details(ReportExport export, ReportParameters parameters) {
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
        putIfPresent(details, "search", parameters.search() == null || parameters.search().isBlank() ? null : true);
        return details;
    }

    private static void putIfPresent(Map<String, Object> details, String key, @Nullable Object value) {
        if (value != null) {
            details.put(key, value.toString());
        }
    }
}
