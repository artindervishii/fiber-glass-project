package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/** A user's saved report configuration. Only its owner sees it. */
@Entity
@Table(name = "report_templates")
public class ReportTemplate {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private ReportKey report;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private @Nullable ReportFormat format;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String parameters;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private @Nullable String columns;

    @Column(name = "include_totals", nullable = false)
    private boolean includeTotals;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected ReportTemplate() {
    }

    ReportTemplate(UUID userId, Instant now) {
        this.userId = userId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void update(String newName, ReportKey newReport, @Nullable ReportFormat newFormat, String newParameters,
                @Nullable String newColumns, boolean newIncludeTotals, Instant now) {
        this.name = newName;
        this.report = newReport;
        this.format = newFormat;
        this.parameters = newParameters;
        this.columns = newColumns;
        this.includeTotals = newIncludeTotals;
        this.updatedAt = now;
    }

    UUID getId() {
        return id;
    }

    UUID getUserId() {
        return userId;
    }

    String getName() {
        return name;
    }

    ReportKey getReport() {
        return report;
    }

    @Nullable ReportFormat getFormat() {
        return format;
    }

    String getParameters() {
        return parameters;
    }

    @Nullable String getColumns() {
        return columns;
    }

    boolean isIncludeTotals() {
        return includeTotals;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }

    long getVersion() {
        return version;
    }
}
