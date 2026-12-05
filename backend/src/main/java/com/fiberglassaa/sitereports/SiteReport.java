package com.fiberglassaa.sitereports;

import com.fiberglassaa.sitereports.api.SiteReportStatus;
import com.fiberglassaa.sitereports.api.WeatherCondition;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/**
 * The daily report of one job site (unique per site and day). Only a DRAFT can change; submitting needs the work
 * performed and the weather. The crew is not stored: it comes from attendance.
 */
@Entity
@Table(name = "site_reports")
class SiteReport {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Version
    private long version;

    @Column(name = "job_site_id", nullable = false, updatable = false)
    private UUID jobSiteId;

    @Column(name = "project_id", nullable = false, updatable = false)
    private UUID projectId;

    @Column(name = "report_date", nullable = false, updatable = false)
    private LocalDate reportDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private SiteReportStatus status;

    @Column(name = "author_employee_id", nullable = false, updatable = false)
    private UUID authorEmployeeId;

    @Enumerated(EnumType.STRING)
    @Column(name = "weather_condition", length = 12)
    private @Nullable WeatherCondition weatherCondition;

    @Column(name = "temperature_c")
    private @Nullable Integer temperatureC;

    @Column(name = "work_performed")
    private @Nullable String workPerformed;

    private @Nullable String obstructions;

    private @Nullable String incidents;

    private @Nullable String notes;

    @ElementCollection
    @CollectionTable(name = "site_report_quantities", joinColumns = @JoinColumn(name = "report_id"))
    @OrderColumn(name = "position")
    private List<SiteReportQuantityRow> quantities = new ArrayList<>();

    @Column(name = "submitted_at")
    private @Nullable Instant submittedAt;

    @Column(name = "submitted_by_employee_id")
    private @Nullable UUID submittedByEmployeeId;

    @Column(name = "reopened_at")
    private @Nullable Instant reopenedAt;

    @Column(name = "reopened_by_user_id")
    private @Nullable UUID reopenedByUserId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SiteReport() {
    }

    SiteReport(UUID jobSiteId, UUID projectId, LocalDate reportDate, UUID authorEmployeeId, Instant now) {
        this.jobSiteId = jobSiteId;
        this.projectId = projectId;
        this.reportDate = reportDate;
        this.authorEmployeeId = authorEmployeeId;
        this.status = SiteReportStatus.DRAFT;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** The written parts of a report; texts are already trimmed, blank ones null. */
    record Content(@Nullable WeatherCondition weatherCondition, @Nullable Integer temperatureC,
                   @Nullable String workPerformed, List<SiteReportQuantityRow> quantities,
                   @Nullable String obstructions, @Nullable String incidents, @Nullable String notes) {
    }

    void edit(Content content, Instant now) {
        weatherCondition = content.weatherCondition();
        temperatureC = content.weatherCondition() == null ? null : content.temperatureC();
        workPerformed = content.workPerformed();
        obstructions = content.obstructions();
        incidents = content.incidents();
        notes = content.notes();
        if (!quantities.equals(content.quantities())) {
            quantities.clear();
            quantities.addAll(content.quantities());
        }
        updatedAt = now;
    }

    void submit(UUID employeeId, Instant now) {
        status = SiteReportStatus.SUBMITTED;
        submittedAt = now;
        submittedByEmployeeId = employeeId;
        updatedAt = now;
    }

    /** DRAFT again; the earlier submission stays recorded until the next one. */
    void reopen(UUID userId, Instant now) {
        status = SiteReportStatus.DRAFT;
        reopenedAt = now;
        reopenedByUserId = userId;
        updatedAt = now;
    }

    boolean isDraft() {
        return status == SiteReportStatus.DRAFT;
    }

    UUID getId() {
        return id;
    }

    long getVersion() {
        return version;
    }

    UUID getJobSiteId() {
        return jobSiteId;
    }

    UUID getProjectId() {
        return projectId;
    }

    LocalDate getReportDate() {
        return reportDate;
    }

    SiteReportStatus getStatus() {
        return status;
    }

    UUID getAuthorEmployeeId() {
        return authorEmployeeId;
    }

    @Nullable WeatherCondition getWeatherCondition() {
        return weatherCondition;
    }

    @Nullable Integer getTemperatureC() {
        return temperatureC;
    }

    @Nullable String getWorkPerformed() {
        return workPerformed;
    }

    @Nullable String getObstructions() {
        return obstructions;
    }

    @Nullable String getIncidents() {
        return incidents;
    }

    @Nullable String getNotes() {
        return notes;
    }

    List<SiteReportQuantityRow> getQuantities() {
        return List.copyOf(quantities);
    }

    @Nullable Instant getSubmittedAt() {
        return submittedAt;
    }

    @Nullable UUID getSubmittedByEmployeeId() {
        return submittedByEmployeeId;
    }

    @Nullable Instant getReopenedAt() {
        return reopenedAt;
    }

    @Nullable UUID getReopenedByUserId() {
        return reopenedByUserId;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }
}
