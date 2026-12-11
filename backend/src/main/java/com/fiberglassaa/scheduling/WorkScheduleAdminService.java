package com.fiberglassaa.scheduling;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.scheduling.api.CreateWorkScheduleRequest;
import com.fiberglassaa.scheduling.api.UpdateWorkScheduleRequest;
import com.fiberglassaa.scheduling.api.WorkScheduleDay;
import com.fiberglassaa.scheduling.api.WorkScheduleResponse;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Work schedules for the dashboard (reading: schedules.manage or employees.manage). A working day may have a start and
 * an end time; they turn on the clock-in and clock-out reminders for everyone on the schedule.
 */
@Service
public class WorkScheduleAdminService {

    private final WorkScheduleRepository schedules;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public WorkScheduleAdminService(WorkScheduleRepository schedules, AccessScope accessScope, AuditService audit,
                                    Clock clock) {
        this.schedules = schedules;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<WorkScheduleResponse> list() {
        requireReader();
        return schedules.findAllWithDays().stream().map(WorkScheduleAdminService::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public WorkScheduleResponse get(UUID scheduleId) {
        requireReader();
        return toResponse(load(scheduleId));
    }

    @Transactional
    public WorkScheduleResponse create(CreateWorkScheduleRequest request) {
        accessScope.require(GlobalPermission.SCHEDULES_MANAGE);
        String name = request.name().strip();
        if (schedules.existsByNameIgnoreCase(name)) {
            throw duplicateName();
        }
        WorkSchedule schedule = schedules.save(new WorkSchedule(name, request.description(), minutes(request.days()),
                times(request.days()), clock.instant()));
        audit.record("WORK_SCHEDULE_CREATED", "WORK_SCHEDULE", schedule.getId(), null,
                Map.of("name", name, "days", request.days()));
        return toResponse(schedule);
    }

    @Transactional
    public WorkScheduleResponse update(UUID scheduleId, UpdateWorkScheduleRequest request) {
        accessScope.require(GlobalPermission.SCHEDULES_MANAGE);
        WorkSchedule schedule = load(scheduleId);
        Versions.require(schedule.getVersion(), request.version());
        String name = request.name().strip();
        if (!name.equalsIgnoreCase(schedule.getName()) && schedules.existsByNameIgnoreCase(name)) {
            throw duplicateName();
        }
        schedule.update(name, request.description(), request.active(), minutes(request.days()), times(request.days()),
                clock.instant());
        schedules.saveAndFlush(schedule);
        audit.record("WORK_SCHEDULE_UPDATED", "WORK_SCHEDULE", scheduleId, null, Map.of("days", request.days()));
        return toResponse(schedule);
    }

    private void requireReader() {
        if (!accessScope.has(GlobalPermission.SCHEDULES_MANAGE) && !accessScope.has(GlobalPermission.EMPLOYEES_MANAGE)) {
            throw ApiException.forbidden();
        }
    }

    private WorkSchedule load(UUID scheduleId) {
        return schedules.findById(scheduleId).orElseThrow(() -> ApiException.notFound("Work schedule not found."));
    }

    private static Map<DayOfWeek, Integer> minutes(List<WorkScheduleDay> days) {
        Map<DayOfWeek, Integer> result = new EnumMap<>(DayOfWeek.class);
        for (int i = 0; i < days.size(); i++) {
            WorkScheduleDay day = days.get(i);
            if (result.put(day.dayOfWeek(), day.targetMinutes()) != null) {
                throw ApiException.invalidField("days[" + i + "].dayOfWeek", FieldErrorCode.NOT_ALLOWED);
            }
        }
        return result;
    }

    /**
     * Start and end per day. Both or neither; only on a day with target minutes; never the same time (an end before
     * the start is an overnight shift).
     */
    private static Map<DayOfWeek, ShiftTimes> times(List<WorkScheduleDay> days) {
        Map<DayOfWeek, ShiftTimes> result = new EnumMap<>(DayOfWeek.class);
        for (int i = 0; i < days.size(); i++) {
            WorkScheduleDay day = days.get(i);
            String field = "days[" + i + "].";
            if (day.startTime() == null && day.endTime() == null) {
                continue;
            }
            if (day.startTime() == null) {
                throw ApiException.invalidField(field + "startTime", FieldErrorCode.REQUIRED);
            }
            if (day.endTime() == null) {
                throw ApiException.invalidField(field + "endTime", FieldErrorCode.REQUIRED);
            }
            if (day.targetMinutes() == 0) {
                throw ApiException.invalidField(field + "startTime", FieldErrorCode.NOT_ALLOWED);
            }
            LocalTime start = LocalTime.parse(day.startTime());
            LocalTime end = LocalTime.parse(day.endTime());
            if (start.equals(end)) {
                throw ApiException.invalidField(field + "endTime", FieldErrorCode.INVALID);
            }
            result.put(day.dayOfWeek(), new ShiftTimes(start, end));
        }
        return result;
    }

    static WorkScheduleResponse toResponse(WorkSchedule schedule) {
        WorkScheduleInfo info = WorkScheduleInfo.of(schedule);
        List<WorkScheduleDay> days = java.util.Arrays.stream(DayOfWeek.values())
                .map(day -> {
                    ShiftTimes times = info.times(day);
                    return new WorkScheduleDay(day, info.minutesByDay().get(day), text(times, true),
                            text(times, false));
                })
                .toList();
        return new WorkScheduleResponse(schedule.getId(), schedule.getName(), schedule.getDescription(),
                schedule.isActive(), info.weeklyMinutes(), days, schedule.getVersion());
    }

    private static @Nullable String text(@Nullable ShiftTimes times, boolean start) {
        return times == null ? null : (start ? times.start() : times.end()).toString();
    }

    private static ApiException duplicateName() {
        return new ApiException(ErrorCode.CONFLICT, "Schedule name already in use.",
                List.of(new ApiFieldError("name", FieldErrorCode.NOT_ALLOWED)));
    }
}
