package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportScheduleFrequency;
import com.fiberglassaa.reports.api.ReportSchedulePeriod;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/** A user's scheduled export. Only its owner sees it; each run is an export owned by the same user. */
@Entity
@Table(name = "report_schedules")
public class ReportSchedule {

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
    @Column(nullable = false, length = 10)
    private ReportFormat format;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String parameters;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private @Nullable ReportSchedulePeriod period;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ReportScheduleFrequency frequency;

    /** ISO day number, Monday = 1. */
    @Column(name = "day_of_week")
    private @Nullable Short dayOfWeek;

    @Column(name = "day_of_month")
    private @Nullable Short dayOfMonth;

    @Column(name = "time_of_day", nullable = false)
    private LocalTime timeOfDay;

    @Column(name = "time_zone", nullable = false, length = 40)
    private String timeZone;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private @Nullable String columns;

    @Column(name = "include_totals", nullable = false)
    private boolean includeTotals;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "next_run_at")
    private @Nullable Instant nextRunAt;

    @Column(name = "last_run_at")
    private @Nullable Instant lastRunAt;

    @Column(name = "last_export_id")
    private @Nullable UUID lastExportId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected ReportSchedule() {
    }

    ReportSchedule(UUID userId, Instant now) {
        this.userId = userId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** Settings of one schedule as the owner saved them. */
    record Settings(String name, ReportKey report, ReportFormat format, String parameters,
                    @Nullable ReportSchedulePeriod period, ReportScheduleFrequency frequency,
                    @Nullable DayOfWeek dayOfWeek, @Nullable Integer dayOfMonth, LocalTime timeOfDay, String timeZone,
                    @Nullable String columns, boolean includeTotals, boolean active) {
    }

    void update(Settings settings, @Nullable Instant nextRun, Instant now) {
        this.name = settings.name();
        this.report = settings.report();
        this.format = settings.format();
        this.parameters = settings.parameters();
        this.period = settings.period();
        this.frequency = settings.frequency();
        this.dayOfWeek = settings.dayOfWeek() == null ? null : (short) settings.dayOfWeek().getValue();
        this.dayOfMonth = settings.dayOfMonth() == null ? null : settings.dayOfMonth().shortValue();
        this.timeOfDay = settings.timeOfDay();
        this.timeZone = settings.timeZone();
        this.columns = settings.columns();
        this.includeTotals = settings.includeTotals();
        this.active = settings.active();
        this.nextRunAt = settings.active() ? nextRun : null;
        this.updatedAt = now;
    }

    /** A run was queued as {@code exportId}; the schedule waits for {@code nextRun}. */
    void ran(UUID exportId, Instant now, Instant nextRun) {
        this.lastRunAt = now;
        this.lastExportId = exportId;
        this.nextRunAt = nextRun;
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

    ReportFormat getFormat() {
        return format;
    }

    String getParameters() {
        return parameters;
    }

    @Nullable ReportSchedulePeriod getPeriod() {
        return period;
    }

    ReportScheduleFrequency getFrequency() {
        return frequency;
    }

    @Nullable DayOfWeek getDayOfWeek() {
        return dayOfWeek == null ? null : DayOfWeek.of(dayOfWeek);
    }

    @Nullable Integer getDayOfMonth() {
        return dayOfMonth == null ? null : dayOfMonth.intValue();
    }

    LocalTime getTimeOfDay() {
        return timeOfDay;
    }

    String getTimeZone() {
        return timeZone;
    }

    @Nullable String getColumns() {
        return columns;
    }

    boolean isIncludeTotals() {
        return includeTotals;
    }

    boolean isActive() {
        return active;
    }

    @Nullable Instant getNextRunAt() {
        return nextRunAt;
    }

    @Nullable Instant getLastRunAt() {
        return lastRunAt;
    }

    @Nullable UUID getLastExportId() {
        return lastExportId;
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
