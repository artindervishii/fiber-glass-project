package com.fiberglassaa.notifications;

import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.EmployeeLeaveDay;
import com.fiberglassaa.leave.LeaveCalendarService;
import com.fiberglassaa.notifications.WorkReminderPlanner.Due;
import com.fiberglassaa.notifications.WorkReminderPlanner.SentKey;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.WorkReminderPolicy;
import com.fiberglassaa.scheduling.Holiday;
import com.fiberglassaa.scheduling.WorkCalendarService;
import com.fiberglassaa.scheduling.WorkScheduleInfo;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends the clock-in and clock-out reminders that are due, as pushes only (nothing appears in the app's list). Each
 * run reads the current schedules, leave and attendance, so changes apply to the next reminder without anything to
 * update. Every reminder is claimed in {@code work_reminders} before its push is queued, in the same transaction: a
 * second run, a restart or a second instance never sends it twice. One employee's failure never stops the others.
 */
@Component
class WorkReminders {

    private static final Logger log = LoggerFactory.getLogger(WorkReminders.class);

    private final EmployeeDirectory employees;
    private final WorkCalendarService calendar;
    private final LeaveCalendarService leave;
    private final AttendanceRecords attendance;
    private final CompanySettingsService settings;
    private final WorkReminderRepository reminders;
    private final NotificationCenter center;
    private final TransactionTemplate transactions;
    private final Clock clock;

    WorkReminders(EmployeeDirectory employees, WorkCalendarService calendar, LeaveCalendarService leave,
                  AttendanceRecords attendance, CompanySettingsService settings, WorkReminderRepository reminders,
                  NotificationCenter center, PlatformTransactionManager transactionManager, Clock clock) {
        this.employees = employees;
        this.calendar = calendar;
        this.leave = leave;
        this.attendance = attendance;
        this.settings = settings;
        this.reminders = reminders;
        this.center = center;
        this.transactions = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    /** Sends what is due now. Returns the number of reminders claimed by this run. */
    int sendDue() {
        WorkReminderPolicy policy = settings.workReminderPolicy();
        if (!policy.enabled()) {
            return 0;
        }
        Instant now = clock.instant();
        List<Candidate> candidates = candidates(now);
        if (candidates.isEmpty()) {
            return 0;
        }
        LocalDate from = candidates.stream().map(c -> c.today().minusDays(1)).min(Comparator.naturalOrder()).orElseThrow();
        LocalDate to = candidates.stream().map(Candidate::today).max(Comparator.naturalOrder()).orElseThrow();
        Set<UUID> ids = candidates.stream().map(c -> c.employee().id()).collect(Collectors.toSet());
        Map<String, Set<LocalDate>> holidays = holidays(candidates, from, to);
        Map<UUID, List<EmployeeLeaveDay>> leaveDays = leave.leaveDaysOf(ids, from, to);
        Map<UUID, List<SessionView>> sessions = sessions(ids, from, to);
        Map<UUID, Set<SentKey>> handled = handled(ids, from, to);
        AttendancePolicy limits = settings.attendancePolicy();

        int claimed = 0;
        for (Candidate candidate : candidates) {
            EmployeeInfo employee = candidate.employee();
            WorkReminderPlanner.Employee input = new WorkReminderPlanner.Employee(employee.timeZone(),
                    candidate.schedule().timesByDay(),
                    WorkReminderPlanner.daysOff(holidays.getOrDefault(employee.holidayRegion(), Set.of()),
                            leaveDays.getOrDefault(employee.id(), List.of()), employee::employedOn),
                    sessions.getOrDefault(employee.id(), List.of()), policy.followUpMinutes(),
                    limits.dailyLimitMinutes());
            for (Due due : WorkReminderPlanner.plan(input, now, handled.getOrDefault(employee.id(), Set.of()))) {
                if (send(employee.id(), due)) {
                    claimed++;
                }
            }
        }
        return claimed;
    }

    /** Deletes records of work days before {@code before}; they can no longer be due. */
    int deleteOlderThan(LocalDate before) {
        return transactions.execute(status -> reminders.deleteOlderThan(before));
    }

    /** Claims the reminder and queues its push, in one transaction. False when it was claimed before or failed. */
    private boolean send(UUID employeeId, Due due) {
        try {
            Boolean claimed = transactions.execute(status -> {
                if (reminders.claim(employeeId, due.workDate(), due.kind().name(), due.dueAt(), clock.instant()) == 0) {
                    return false;
                }
                Map<String, String> data = new LinkedHashMap<>();
                data.put("type", "WORK_REMINDER");
                data.put("reminder", due.kind().name());
                data.put("screen", "HOME");
                data.put("date", due.workDate().toString());
                if (center.pushOnly(employeeId, due.kind().push(), data)) {
                    reminders.markPushed(employeeId, due.workDate(), due.kind());
                }
                return true;
            });
            return Boolean.TRUE.equals(claimed);
        } catch (RuntimeException ex) {
            log.error("Work reminder {} for employee {} failed; retried on the next run", due.kind(), employeeId, ex);
            return false;
        }
    }

    /** Active employees with an account whose schedule has start and end times. */
    private List<Candidate> candidates(Instant now) {
        Map<UUID, EmployeeInfo> active = employees.findAll(employees.activeEmployeeIds());
        Set<UUID> scheduleIds = active.values().stream().map(EmployeeInfo::workScheduleId).collect(Collectors.toSet());
        Map<UUID, WorkScheduleInfo> schedules = calendar.schedules(scheduleIds);
        List<Candidate> result = new ArrayList<>();
        for (EmployeeInfo employee : active.values()) {
            WorkScheduleInfo schedule = schedules.get(employee.workScheduleId());
            if (employee.active() && employee.userId() != null && schedule != null
                    && !schedule.timesByDay().isEmpty()) {
                result.add(new Candidate(employee, schedule, employee.today(clock)));
            }
        }
        return result;
    }

    private Map<String, Set<LocalDate>> holidays(List<Candidate> candidates, LocalDate from, LocalDate to) {
        Map<String, Set<LocalDate>> result = new HashMap<>();
        for (String region : candidates.stream().map(c -> c.employee().holidayRegion()).collect(Collectors.toSet())) {
            result.put(region, calendar.holidays(region, from, to).stream().map(Holiday::date)
                    .collect(Collectors.toSet()));
        }
        return result;
    }

    /** Sessions of the work days in the range plus the open session (which may have started earlier). */
    private Map<UUID, List<SessionView>> sessions(Set<UUID> ids, LocalDate from, LocalDate to) {
        Map<UUID, List<SessionView>> result = new HashMap<>();
        attendance.sessionsOf(ids, from, to).forEach((employeeId, list) -> result.put(employeeId, new ArrayList<>(list)));
        attendance.openSessionsOf(ids).forEach((employeeId, open) -> {
            List<SessionView> list = result.computeIfAbsent(employeeId, id -> new ArrayList<>());
            if (list.stream().noneMatch(session -> session.id().equals(open.id()))) {
                list.add(open);
            }
        });
        return result;
    }

    private Map<UUID, Set<SentKey>> handled(Set<UUID> ids, LocalDate from, LocalDate to) {
        Map<UUID, Set<SentKey>> result = new HashMap<>();
        for (WorkReminder reminder : reminders.findHandled(ids, from, to)) {
            result.computeIfAbsent(reminder.getEmployeeId(), id -> new HashSet<>())
                    .add(new SentKey(reminder.getWorkDate(), reminder.getKind()));
        }
        return result;
    }

    private record Candidate(EmployeeInfo employee, WorkScheduleInfo schedule, LocalDate today) {
    }
}
