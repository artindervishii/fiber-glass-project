package com.fiberglassaa.reports;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.RolePermissionLookup;
import com.fiberglassaa.identity.LoginAccount;
import com.fiberglassaa.identity.UserAccountService;
import com.fiberglassaa.organization.CompanyLogoService;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import jakarta.annotation.PreDestroy;
import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Generates export files in the background. Each run acts as the export's owner with the roles they hold now, so an
 * export whose owner lost access, or was disabled, fails with FORBIDDEN. Progress is stored after every page of rows;
 * a cancelled export stops there and its partial file is deleted. Exports left queued (e.g. by a restart) are
 * picked up again; exports stuck running fail; READY files are deleted when they expire.
 */
@Component
class ReportExportWorker {

    private static final Logger log = LoggerFactory.getLogger(ReportExportWorker.class);
    private static final DateTimeFormatter LOCAL_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    /** A queued export not started within this time was missed (e.g. by a restart) and is submitted again. */
    private static final Duration MISSED_AFTER = Duration.ofMinutes(1);

    private final ReportExportRepository exports;
    private final ReportRunner runner;
    private final ReportStorage storage;
    private final ReportProperties properties;
    private final UserAccountService accounts;
    private final RolePermissionLookup rolePermissions;
    private final CompanySettingsService settings;
    private final CompanyLogoService logos;
    private final TransactionTemplate transactions;
    private final ScheduledExportNotices notices;
    private final JsonMapper json;
    private final Clock clock;
    private final ExecutorService executor;

    ReportExportWorker(ReportExportRepository exports, ReportRunner runner, ReportStorage storage,
                       ReportProperties properties, UserAccountService accounts, RolePermissionLookup rolePermissions,
                       CompanySettingsService settings, CompanyLogoService logos, TransactionTemplate transactions,
                       ScheduledExportNotices notices, JsonMapper json, Clock clock) {
        this.exports = exports;
        this.runner = runner;
        this.storage = storage;
        this.properties = properties;
        this.accounts = accounts;
        this.rolePermissions = rolePermissions;
        this.settings = settings;
        this.logos = logos;
        this.transactions = transactions;
        this.notices = notices;
        this.json = json;
        this.clock = clock;
        this.executor = Executors.newFixedThreadPool(Math.max(1, properties.workers()),
                Thread.ofPlatform().name("report-export-", 0).daemon(true).factory());
    }

    /** Starts the export once the transaction that queued it has committed. */
    void submitAfterCommit(UUID exportId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    submit(exportId);
                }
            });
        } else {
            submit(exportId);
        }
    }

    void submit(UUID exportId) {
        executor.execute(() -> run(exportId));
    }

    /** Generates one export if it is still queued; any outcome is stored on the export. */
    void run(UUID exportId) {
        Integer claimed = transactions.execute(status -> exports.claim(exportId, clock.instant()));
        if (claimed == null || claimed == 0) {
            return;
        }
        Optional<ReportExport> found = transactions.execute(status -> exports.findById(exportId));
        if (found == null || found.isEmpty()) {
            return;
        }
        ReportExport export = found.get();
        try {
            LoginAccount account = accounts.getAccount(export.getUserId());
            if (!account.enabled()) {
                fail(export, ErrorCode.FORBIDDEN);
                return;
            }
            actAs(account);
            ReportParameters parameters = json.readValue(export.getParameters(), ReportParameters.class);
            List<String> columns = export.getColumns() == null ? null
                    : json.readValue(export.getColumns(), ReportExportService.COLUMN_LIST);
            PreparedReport report = tracked(export.getId(), ReportLayout.apply(
                    runner.prepare(export.getReport(), parameters), columns, export.isIncludeTotals()));
            Path part = storage.temporary(export.getId(), export.getFormat());
            long rows;
            try (OutputStream out = new BufferedOutputStream(Files.newOutputStream(part))) {
                rows = ReportFiles.write(report, export.getFormat(), out, subtitle(export.getReport(), parameters),
                        logo(export.getFormat()));
            }
            long size = Files.size(part);
            storage.publish(part, export.getId(), export.getFormat());
            String fileName = properties.filePrefix() + "_" + report.baseName() + "."
                    + ReportCatalog.extension(export.getFormat());
            Integer completed = transactions.execute(status -> {
                int updated = exports.complete(export.getId(), fileName, size, rows, clock.instant());
                if (updated == 1) {
                    notices.finished(export, true);
                }
                return updated;
            });
            if (completed == null || completed == 0) {
                storage.delete(export.getId(), export.getFormat());
            }
        } catch (ExportCancelled ex) {
            log.info("Report export {} was cancelled", export.getId());
            deleteFile(export);
        } catch (ApiException ex) {
            ErrorCode code = ex.code() == ErrorCode.FORBIDDEN || ex.code() == ErrorCode.VALIDATION_FAILED
                    ? ex.code() : ErrorCode.INTERNAL_ERROR;
            log.warn("Report export {} failed with {}", export.getId(), ex.code());
            fail(export, code);
        } catch (IOException | RuntimeException ex) {
            log.error("Report export {} failed", export.getId(), ex);
            fail(export, ErrorCode.INTERNAL_ERROR);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    /** The company logo for PDF title pages; other formats carry none. */
    private byte @Nullable [] logo(ReportFormat format) {
        return format == ReportFormat.PDF
                ? logos.current().map(CompanyLogoService.Logo::content).orElse(null) : null;
    }

    /** Picks up missed exports, fails lost ones and deletes expired files. */
    @Scheduled(fixedDelayString = "${app.reports.maintenance-interval:PT1M}")
    void maintain() {
        Instant now = clock.instant();
        List<UUID> missed = exports.findQueuedBefore(now.minus(MISSED_AFTER));
        missed.forEach(this::submit);
        for (UUID lost : exports.findRunningSince(now.minus(properties.staleAfter()))) {
            log.warn("Report export {} did not finish in time", lost);
            transactions.executeWithoutResult(status -> {
                if (exports.fail(lost, ErrorCode.INTERNAL_ERROR, now) == 1) {
                    exports.findById(lost).ifPresent(export -> notices.finished(export, false));
                }
            });
        }
        deleteExpired(now);
    }

    /** Deletes the files of READY exports past their expiry and marks them EXPIRED. */
    void deleteExpired(Instant now) {
        for (ReportExport export : exports.findExpired(now)) {
            try {
                storage.delete(export.getId(), export.getFormat());
                transactions.executeWithoutResult(status -> exports.expire(export.getId()));
            } catch (IOException ex) {
                log.error("Could not delete the file of expired report export {}", export.getId(), ex);
            }
        }
    }

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }

    private void fail(ReportExport export, ErrorCode code) {
        transactions.executeWithoutResult(status -> {
            if (exports.fail(export.getId(), code, clock.instant()) == 1) {
                notices.finished(export, false);
            }
        });
        deleteFile(export);
    }

    private void deleteFile(ReportExport export) {
        try {
            storage.delete(export.getId(), export.getFormat());
        } catch (IOException ex) {
            log.error("Could not delete the partial file of report export {}", export.getId(), ex);
        }
    }

    /**
     * The report with its progress recorded after every page of rows; stops with {@link ExportCancelled} once the
     * export is no longer RUNNING (cancelled or deleted by its owner).
     */
    private PreparedReport tracked(UUID exportId, PreparedReport report) {
        Long expected = report.totalRows();
        recordProgress(exportId, 0, expected);
        return new PreparedReport(report.key(), report.baseName(), report.columns(), expected, sink ->
                report.body().writeTo(new ReportRowSink() {
                    private long rows;

                    @Override
                    public void row(List<?> cells) throws IOException {
                        sink.row(cells);
                        rows++;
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
                        recordProgress(exportId, rows, expected);
                    }

                    @Override
                    public boolean wantsMore() {
                        return sink.wantsMore();
                    }
                }));
    }

    private void recordProgress(UUID exportId, long rows, @Nullable Long expected) {
        Integer updated = transactions.execute(status -> exports.progress(exportId, rows, expected));
        if (updated == null || updated == 0) {
            throw new ExportCancelled();
        }
    }

    /** The export stopped being RUNNING while it was written. */
    private static final class ExportCancelled extends RuntimeException {
        ExportCancelled() {
            super(null, null, false, false);
        }
    }

    /** The owner as they are now: current roles and permissions, not those of the request that queued the export. */
    private void actAs(LoginAccount account) {
        Set<String> roles = account.roles();
        Set<String> permissions = rolePermissions.permissionsForRoles(roles);
        List<GrantedAuthority> authorities = new ArrayList<>();
        roles.forEach(role -> authorities.add(new SimpleGrantedAuthority("ROLE_" + role)));
        permissions.forEach(permission -> authorities.add(new SimpleGrantedAuthority(permission)));
        CurrentUser user = new CurrentUser(account.userId(), account.employeeId(), roles, permissions);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(user, null, authorities));
        SecurityContextHolder.setContext(context);
    }

    /** The PDF subtitle: the period or year, and when the file was made (company time zone). */
    private String subtitle(ReportKey report, ReportParameters parameters) {
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        String generated = "Generated " + LOCAL_TIME.format(clock.instant().atZone(zone)) + " (" + zone.getId() + ")";
        if (report == ReportKey.LEAVE_BALANCES && parameters.year() != null) {
            return "Year " + parameters.year() + " · " + generated;
        }
        if (parameters.from() != null && parameters.to() != null) {
            return parameters.from() + " – " + parameters.to() + " · " + generated;
        }
        return generated;
    }
}
