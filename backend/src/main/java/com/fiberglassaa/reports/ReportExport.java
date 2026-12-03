package com.fiberglassaa.reports;

import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.reports.api.ReportExportStatus;
import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/** One export of a user's export history. Status changes go through {@link ReportExportRepository}'s updates. */
@Entity
@Table(name = "report_exports")
public class ReportExport {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private ReportKey report;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ReportFormat format;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ReportExportStatus status;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String parameters;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "started_at")
    private @Nullable Instant startedAt;

    @Column(name = "completed_at")
    private @Nullable Instant completedAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "file_name", length = 200)
    private @Nullable String fileName;

    @Column(name = "size_bytes")
    private @Nullable Long sizeBytes;

    @Column(name = "row_count")
    private @Nullable Long rowCount;

    @Enumerated(EnumType.STRING)
    @Column(name = "failure_code", length = 40)
    private @Nullable ErrorCode failureCode;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private @Nullable String columns;

    @Column(name = "include_totals", nullable = false)
    private boolean includeTotals;

    @Column(name = "rows_written")
    private @Nullable Long rowsWritten;

    @Column(name = "expected_rows")
    private @Nullable Long expectedRows;

    @Column(name = "schedule_id")
    private @Nullable UUID scheduleId;

    protected ReportExport() {
    }

    ReportExport(UUID userId, ReportKey report, ReportFormat format, String parameters, Instant createdAt,
                 Instant expiresAt) {
        this(userId, report, format, parameters, null, false, createdAt, expiresAt);
    }

    /** @param columns JSON array of the chosen column keys, null for all columns */
    ReportExport(UUID userId, ReportKey report, ReportFormat format, String parameters, @Nullable String columns,
                 boolean includeTotals, Instant createdAt, Instant expiresAt) {
        this(userId, report, format, parameters, columns, includeTotals, null, createdAt, expiresAt);
    }

    /** @param scheduleId the scheduled export that made it, null when its owner started it */
    ReportExport(UUID userId, ReportKey report, ReportFormat format, String parameters, @Nullable String columns,
                 boolean includeTotals, @Nullable UUID scheduleId, Instant createdAt, Instant expiresAt) {
        this.scheduleId = scheduleId;
        this.userId = userId;
        this.report = report;
        this.format = format;
        this.status = ReportExportStatus.QUEUED;
        this.parameters = parameters;
        this.columns = columns;
        this.includeTotals = includeTotals;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public ReportKey getReport() {
        return report;
    }

    public ReportFormat getFormat() {
        return format;
    }

    public ReportExportStatus getStatus() {
        return status;
    }

    public String getParameters() {
        return parameters;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public @Nullable Instant getStartedAt() {
        return startedAt;
    }

    public @Nullable Instant getCompletedAt() {
        return completedAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public @Nullable String getFileName() {
        return fileName;
    }

    public @Nullable Long getSizeBytes() {
        return sizeBytes;
    }

    public @Nullable Long getRowCount() {
        return rowCount;
    }

    public @Nullable ErrorCode getFailureCode() {
        return failureCode;
    }

    public @Nullable String getColumns() {
        return columns;
    }

    public boolean isIncludeTotals() {
        return includeTotals;
    }

    public @Nullable Long getRowsWritten() {
        return rowsWritten;
    }

    public @Nullable Long getExpectedRows() {
        return expectedRows;
    }

    public @Nullable UUID getScheduleId() {
        return scheduleId;
    }
}
