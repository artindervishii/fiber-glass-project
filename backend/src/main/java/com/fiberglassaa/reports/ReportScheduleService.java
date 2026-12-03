package com.fiberglassaa.reports;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.reports.api.ReportScheduleFrequency;
import com.fiberglassaa.reports.api.ReportSchedulePeriod;
import com.fiberglassaa.reports.api.ReportScheduleRequest;
import com.fiberglassaa.reports.api.ReportScheduleResponse;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * The signed-in user's scheduled exports. Saving checks the report and its filters as a run today would (so mistakes
 * show at once); every run is checked again as the owner is then. Times are in the company time zone.
 */
@Service
class ReportScheduleService {

    private static final Set<String> SORTABLE = Set.of("name", "nextRunAt", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by("name");
    private static final Set<ReportSchedulePeriod> DAY_PERIODS = EnumSet.of(ReportSchedulePeriod.PREVIOUS_DAY,
            ReportSchedulePeriod.PREVIOUS_WEEK, ReportSchedulePeriod.PREVIOUS_MONTH);
    private static final Set<ReportSchedulePeriod> YEAR_PERIODS = EnumSet.of(ReportSchedulePeriod.CURRENT_YEAR,
            ReportSchedulePeriod.PREVIOUS_YEAR);

    private final ReportScheduleRepository schedules;
    private final ReportRunner runner;
    private final AccessScope accessScope;
    private final CompanySettingsService settings;
    private final AuditService audit;
    private final JsonMapper json;
    private final Clock clock;

    ReportScheduleService(ReportScheduleRepository schedules, ReportRunner runner, AccessScope accessScope,
                          CompanySettingsService settings, AuditService audit, JsonMapper json,
                          Clock clock) {
        this.schedules = schedules;
        this.runner = runner;
        this.accessScope = accessScope;
        this.settings = settings;
        this.audit = audit;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportScheduleResponse> list(Pageable pageable) {
        return PageResponse.of(schedules.findByUserId(accessScope.currentUserId(),
                Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT)), this::toResponse);
    }

    @Transactional(readOnly = true)
    public ReportScheduleResponse get(UUID scheduleId) {
        return toResponse(loadOwn(scheduleId));
    }

    @Transactional
    public ReportScheduleResponse create(ReportScheduleRequest request) {
        ReportSchedule schedule = new ReportSchedule(accessScope.currentUserId(), clock.instant());
        apply(schedule, request, null);
        ReportSchedule saved = schedules.saveAndFlush(schedule);
        record("REPORT_SCHEDULE_CREATED", saved);
        return toResponse(saved);
    }

    /** CONFLICT when {@code version} is not the one stored. */
    @Transactional
    public ReportScheduleResponse update(UUID scheduleId, ReportScheduleRequest request) {
        ReportSchedule schedule = loadOwn(scheduleId);
        if (request.version() == null) {
            throw ApiException.invalidField("version", FieldErrorCode.REQUIRED);
        }
        if (request.version() != schedule.getVersion()) {
            throw ApiException.conflict("The schedule was changed in the meantime.");
        }
        apply(schedule, request, schedule.getId());
        ReportSchedule saved = schedules.saveAndFlush(schedule);
        record("REPORT_SCHEDULE_UPDATED", saved);
        return toResponse(saved);
    }

    /** Its past exports stay in the history (without the link to the schedule). */
    @Transactional
    public void delete(UUID scheduleId) {
        ReportSchedule schedule = loadOwn(scheduleId);
        schedules.delete(schedule);
        record("REPORT_SCHEDULE_DELETED", schedule);
    }

    private void apply(ReportSchedule schedule, ReportScheduleRequest request, @Nullable UUID existingId) {
        ReportKey report = request.report();
        if (!runner.canRun(report)) {
            throw ApiException.forbidden();
        }
        List<String> columns = ReportLayout.validColumns(report, request.columns());
        requireFittingPeriod(report, request.period());
        DayOfWeek dayOfWeek = request.frequency() == ReportScheduleFrequency.WEEKLY
                ? required(request.dayOfWeek(), "dayOfWeek") : null;
        Integer dayOfMonth = request.frequency() == ReportScheduleFrequency.MONTHLY
                ? required(request.dayOfMonth(), "dayOfMonth") : null;
        String name = request.name().strip();
        if (schedules.nameTaken(schedule.getUserId(), name, existingId)) {
            throw ApiException.invalidField("name", FieldErrorCode.NOT_ALLOWED);
        }
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        Instant now = clock.instant();
        // The filters as a run today would use them: access, scope, period limit and unknown IDs fail now.
        ReportParameters stored = withoutPeriod(request.parameters(), request.period());
        runner.prepare(report, ScheduleCalendar.resolve(stored, request.period(), now.atZone(zone).toLocalDate()));
        boolean active = !Boolean.FALSE.equals(request.active());
        Instant next = ScheduleCalendar.nextRun(request.frequency(), dayOfWeek, dayOfMonth, request.timeOfDay(), zone,
                now);
        schedule.update(new ReportSchedule.Settings(name, report, request.format(), json.writeValueAsString(stored),
                request.period(), request.frequency(), dayOfWeek, dayOfMonth, request.timeOfDay(), zone.getId(),
                columns == null ? null : json.writeValueAsString(columns),
                Boolean.TRUE.equals(request.includeTotals()), active), next, now);
    }

    /**
     * Reports over a period need a day, week or month period; leave balances a year period; leave requests may have
     * a day, week or month period or none.
     */
    private static void requireFittingPeriod(ReportKey report, @Nullable ReportSchedulePeriod period) {
        boolean fits = switch (report) {
            case LEAVE_BALANCES -> period != null && YEAR_PERIODS.contains(period);
            case LEAVE_REQUESTS -> period == null || DAY_PERIODS.contains(period);
            default -> period != null && DAY_PERIODS.contains(period);
        };
        if (!fits) {
            throw ApiException.invalidField("period", period == null ? FieldErrorCode.REQUIRED : FieldErrorCode.INVALID);
        }
    }

    /** The stored filters: a period replaces from/to (and year), so they are not kept. */
    private static ReportParameters withoutPeriod(ReportParameters parameters, @Nullable ReportSchedulePeriod period) {
        if (period == null) {
            return parameters;
        }
        return new ReportParameters(null, null, parameters.teamId(), parameters.employeeId(), parameters.search(),
                parameters.active(), parameters.leaveStatus(), parameters.leaveType(), null, parameters.projectId(),
                parameters.approval());
    }

    private ReportSchedule loadOwn(UUID scheduleId) {
        return schedules.findByIdAndUserId(scheduleId, accessScope.currentUserId())
                .orElseThrow(() -> ApiException.notFound("Schedule not found."));
    }

    private void record(String action, ReportSchedule schedule) {
        audit.record(action, "REPORT_SCHEDULE", schedule.getId(), null, Map.of("report", schedule.getReport().name(),
                "format", schedule.getFormat().name(), "frequency", schedule.getFrequency().name(),
                "active", String.valueOf(schedule.isActive())));
    }

    private ReportScheduleResponse toResponse(ReportSchedule schedule) {
        return new ReportScheduleResponse(schedule.getId(), schedule.getName(), schedule.getReport(),
                schedule.getFormat(), json.readValue(schedule.getParameters(), ReportParameters.class),
                schedule.getPeriod(), schedule.getFrequency(), schedule.getDayOfWeek(), schedule.getDayOfMonth(),
                schedule.getTimeOfDay(), schedule.getTimeZone(),
                schedule.getColumns() == null ? null
                        : json.readValue(schedule.getColumns(), ReportExportService.COLUMN_LIST),
                schedule.isIncludeTotals(), schedule.isActive(), schedule.getNextRunAt(), schedule.getLastRunAt(),
                schedule.getLastExportId(), schedule.getCreatedAt(), schedule.getUpdatedAt(), schedule.getVersion());
    }

    private static <T> T required(@Nullable T value, String field) {
        if (value == null) {
            throw ApiException.invalidField(field, FieldErrorCode.REQUIRED);
        }
        return value;
    }
}
