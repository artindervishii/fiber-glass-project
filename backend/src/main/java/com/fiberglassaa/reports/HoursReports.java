package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.JobSiteLocation;
import com.fiberglassaa.organization.ProjectDirectory;
import com.fiberglassaa.organization.ProjectDirectory.ProjectLabel;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.reports.api.ReportApproval;
import com.fiberglassaa.reports.api.ReportApprovalWeeks;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportWeekInclusion;
import com.fiberglassaa.reports.api.ReportWeekStatus;
import com.fiberglassaa.timesheet.LeaveEntry;
import com.fiberglassaa.timesheet.TimesheetCalculator;
import com.fiberglassaa.timesheet.TimesheetCalculator.Day;
import com.fiberglassaa.timesheet.TimesheetCalculator.SessionResult;
import com.fiberglassaa.timesheet.TimesheetService;
import com.fiberglassaa.timesheet.TimesheetService.PeriodSummary;
import com.fiberglassaa.timesheet.TimesheetSummaryFilter;
import com.fiberglassaa.timesheet.TimesheetSummaryService;
import com.fiberglassaa.timesheet.api.DayStatus;
import com.fiberglassaa.timesheet.api.DayType;
import com.fiberglassaa.timesheet.api.SessionFlag;
import com.fiberglassaa.weekreview.WeekApprovals;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import java.io.IOException;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

/**
 * The hours reports of the drawn catalog, built from the figures the timesheet views show (due auto-stops applied,
 * the company's overtime rule, approved leave credited). Employees and checks are those of the hours summary
 * (timesheets.read team/all, the period limit); the weekly hours review decides which weeks payroll reports include.
 * Rows of one employee are announced with {@link ReportRowSink#group} so files can give each employee a sheet or
 * page.
 */
@Component
class HoursReports {

    static final int PAGE_SIZE = ReportService.PAGE_SIZE;
    private static final DateTimeFormatter LOCAL_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final TimesheetSummaryService summaries;
    private final TimesheetService timesheets;
    private final TeamDirectory teams;
    private final AssignmentDirectory assignments;
    private final ProjectDirectory projects;
    private final WeekApprovals approvals;
    private final CompanySettingsService settings;
    private final AccessScope accessScope;
    private final Clock clock;

    HoursReports(TimesheetSummaryService summaries, TimesheetService timesheets, TeamDirectory teams,
                 AssignmentDirectory assignments, ProjectDirectory projects, WeekApprovals approvals,
                 CompanySettingsService settings, AccessScope accessScope, Clock clock) {
        this.summaries = summaries;
        this.timesheets = timesheets;
        this.teams = teams;
        this.assignments = assignments;
        this.projects = projects;
        this.approvals = approvals;
        this.settings = settings;
        this.accessScope = accessScope;
        this.clock = clock;
    }

    /** Writes the rows of one employee of a page; the page's teams and its days are at hand. */
    @FunctionalInterface
    private interface EmployeeRows {
        void write(ReportRowSink sink, EmployeeInfo employee, @Nullable IdName team, List<Day> days)
                throws IOException;
    }

    /** Recorded hours per employee and day (days with a target, work or leave), with the ISO week. */
    PreparedReport workingHours(TimesheetSummaryFilter filter) {
        return perEmployee(ReportKey.WORKING_HOURS, filter, (sink, employee, team, days) -> {
            ZoneId zone = employee.timeZone();
            for (Day day : days) {
                if (day.targetMinutes() == 0 && day.sessions().isEmpty() && day.leave() == null) {
                    continue;
                }
                sink.row(Arrays.asList(employee.employeeNumber(), employee.displayName(), name(team),
                        day.date().toString(), week(day.date()), day.dayType().name(), zone.getId(),
                        local(day.firstStartAt(), zone), local(day.lastEndAt(), zone), day.targetMinutes(),
                        day.workedMinutes(), day.creditedMinutes(), day.breakMinutes(), day.overtimeMinutes(),
                        approvedLeave(day), statuses(day)));
            }
        });
    }

    /** Hours above the target per employee and ISO week, each week cut to the period. */
    PreparedReport overtime(TimesheetSummaryFilter filter) {
        return perEmployee(ReportKey.OVERTIME, filter, (sink, employee, team, days) -> {
            Map<LocalDate, List<Day>> weeks = new TreeMap<>();
            for (Day day : days) {
                weeks.computeIfAbsent(day.date().with(DayOfWeek.MONDAY), monday -> new ArrayList<>()).add(day);
            }
            for (List<Day> week : weeks.values()) {
                TimesheetCalculator.Totals totals = TimesheetCalculator.totals(week);
                sink.row(Arrays.asList(employee.employeeNumber(), employee.displayName(), name(team),
                        week(week.getFirst().date()), week.getFirst().date().toString(),
                        week.getLast().date().toString(), totals.targetMinutes(), totals.workedMinutes(),
                        totals.creditedMinutes(), totals.overtimeMinutes()));
            }
        });
    }

    /** Worked days with their recorded breaks, the rest the break rule counts and the statutory break. */
    PreparedReport breakDurations(TimesheetSummaryFilter filter) {
        TimesheetCalculator.Rules rules = TimesheetCalculator.Rules.of(settings.attendancePolicy());
        return perEmployee(ReportKey.BREAK_DURATIONS, filter, (sink, employee, team, days) -> {
            Instant now = clock.instant();
            for (Day day : days) {
                if (day.sessions().isEmpty()) {
                    continue;
                }
                int rest = TimesheetCalculator.restMinutes(day, now);
                int required = TimesheetCalculator.requiredBreakMinutes(day.workedMinutes(), rules);
                boolean tooShort = day.sessions().stream()
                        .anyMatch(result -> result.flags().contains(SessionFlag.BREAK_TOO_SHORT));
                sink.row(Arrays.asList(employee.employeeNumber(), employee.displayName(), name(team),
                        day.date().toString(), day.workedMinutes(), day.breakMinutes(), rest, required,
                        tooShort ? Math.max(0, required - rest) : 0, tooShort));
            }
        });
    }

    /**
     * One timesheet per employee: every day of the period whose week the approval filter lets through, with the
     * projects worked on, approved leave and the week's review status.
     */
    PreparedReport monthlyTimesheets(TimesheetSummaryFilter filter, @Nullable ReportApproval requested) {
        ReportApproval approval = approvalOrDefault(requested);
        return perEmployee(ReportKey.MONTHLY_TIMESHEETS, filter, (sink, employee, team, days) -> {
            ZoneId zone = employee.timeZone();
            Map<LocalDate, WeekReviewStatus> weeks = weekStatuses(employee, filter);
            Map<UUID, JobSiteLocation> sites = assignments.jobSiteLocations(days.stream()
                    .flatMap(day -> day.sessions().stream())
                    .map(result -> result.session().jobSiteId()).filter(Objects::nonNull).collect(Collectors.toSet()));
            LocalDate today = employee.today(clock);
            for (Day day : days) {
                WeekReviewStatus status = weeks.getOrDefault(monday(day), WeekReviewStatus.NOT_REVIEWED);
                if (!included(approval, status, monday(day), today)) {
                    continue;
                }
                String projectNames = day.sessions().stream()
                        .map(result -> result.session().jobSiteId())
                        .filter(Objects::nonNull)
                        .map(sites::get)
                        .filter(Objects::nonNull)
                        .map(site -> site.project().name())
                        .collect(Collectors.toCollection(LinkedHashSet::new)).stream()
                        .collect(Collectors.joining(", "));
                sink.row(Arrays.asList(employee.employeeNumber(), employee.displayName(), name(team),
                        day.date().toString(), day.dayType().name(), zone.getId(), local(day.firstStartAt(), zone),
                        local(day.lastEndAt(), zone), day.breakMinutes(), day.workedMinutes(), day.targetMinutes(),
                        day.creditedMinutes(), day.overtimeMinutes(), projectNames.isEmpty() ? null : projectNames,
                        approvedLeave(day), status.name()));
            }
        });
    }

    /**
     * Leave days (approved or pending) and past workdays with a target but nothing recorded, of the employees whose
     * leave the caller may also read.
     */
    PreparedReport absences(TimesheetSummaryFilter filter) {
        return perEmployee(ReportKey.ABSENCES, filter, (sink, employee, team, days) -> {
            if (!accessScope.can(ScopedPermission.LEAVE_READ, employee.id())) {
                return;
            }
            LocalDate today = employee.today(clock);
            for (Day day : days) {
                LeaveEntry leave = day.leave();
                String absence;
                String status = null;
                if (leave != null) {
                    absence = leave.type().name();
                    status = leave.status().name();
                } else if (day.dayType() == DayType.WORKDAY && day.targetMinutes() > 0 && day.sessions().isEmpty()
                        && day.date().isBefore(today)) {
                    absence = "NO_RECORD";
                } else {
                    continue;
                }
                sink.row(Arrays.asList(employee.employeeNumber(), employee.displayName(), name(team),
                        day.date().toString(), absence, status, day.targetMinutes(), day.creditedMinutes()));
            }
        });
    }

    /** Recorded and contracted hours per team (employees without a team last). */
    PreparedReport teamHours(TimesheetSummaryFilter filter) {
        Page<EmployeeInfo> first = summaries.employees(filter, PageRequest.of(0, PAGE_SIZE));
        return new PreparedReport(ReportKey.TEAM_HOURS, baseName(ReportKey.TEAM_HOURS, null, filter),
                ReportCatalog.columns(ReportKey.TEAM_HOURS), null, sink -> {
            Map<UUID, TeamTotals> byTeam = new HashMap<>();
            TeamTotals noTeam = new TeamTotals(null);
            Page<EmployeeInfo> page = first;
            while (true) {
                Map<UUID, PeriodSummary> figures = timesheets.periodSummaries(page.getContent(), filter.from(),
                        filter.to());
                Map<UUID, IdName> teamsOf = teams.teamsOf(figures.keySet());
                for (Map.Entry<UUID, PeriodSummary> entry : figures.entrySet()) {
                    IdName team = teamsOf.get(entry.getKey());
                    TeamTotals totals = team == null ? noTeam
                            : byTeam.computeIfAbsent(team.id(), id -> new TeamTotals(team));
                    totals.add(entry.getValue());
                }
                if (!page.hasNext()) {
                    break;
                }
                page = summaries.employees(filter, page.nextPageable());
            }
            List<TeamTotals> rows = new ArrayList<>(byTeam.values());
            rows.sort(Comparator.comparing(totals -> Objects.requireNonNull(totals.team).name()));
            if (noTeam.employees > 0) {
                rows.add(noTeam);
            }
            for (TeamTotals totals : rows) {
                if (!sink.wantsMore()) {
                    return;
                }
                sink.row(Arrays.asList(name(totals.team), totals.employees, filter.from().toString(),
                        filter.to().toString(), totals.target, totals.worked, totals.credited, totals.breaks,
                        totals.overtime, totals.missing, totals.workedDays));
            }
            sink.flush();
        });
    }

    /**
     * Recorded hours per project, job site and employee; with {@code projectId}, only sessions at that project's
     * job sites. Sessions without a job site appear without project (unless a project is chosen).
     */
    PreparedReport projectHours(TimesheetSummaryFilter filter, @Nullable UUID projectId) {
        ProjectLabel chosen = null;
        if (projectId != null) {
            chosen = projects.find(projectId)
                    .orElseThrow(() -> ApiException.invalidField("parameters.projectId", FieldErrorCode.INVALID));
        }
        Page<EmployeeInfo> first = summaries.employees(filter, PageRequest.of(0, PAGE_SIZE));
        return new PreparedReport(ReportKey.PROJECT_HOURS,
                baseName(ReportKey.PROJECT_HOURS, chosen == null ? null : chosen.code(), filter),
                ReportCatalog.columns(ReportKey.PROJECT_HOURS),
                null, sink -> {
            List<SiteHours> all = new ArrayList<>();
            Page<EmployeeInfo> page = first;
            while (true) {
                Map<UUID, IdName> teamsOf = teams.teamsOf(page.getContent().stream().map(EmployeeInfo::id).toList());
                for (EmployeeInfo employee : page) {
                    Map<UUID, SiteHours> bySite = new LinkedHashMap<>();
                    SiteHours withoutSite = new SiteHours(employee, teamsOf.get(employee.id()), null);
                    for (Day day : timesheets.periodDays(employee, filter.from(), filter.to())) {
                        for (SessionResult result : day.sessions()) {
                            UUID site = result.session().jobSiteId();
                            SiteHours hours = site == null ? withoutSite : bySite.computeIfAbsent(site,
                                    id -> new SiteHours(employee, teamsOf.get(employee.id()), id));
                            hours.add(result, day.date());
                        }
                    }
                    all.addAll(bySite.values());
                    if (withoutSite.sessions > 0) {
                        all.add(withoutSite);
                    }
                }
                if (!page.hasNext()) {
                    break;
                }
                page = summaries.employees(filter, page.nextPageable());
            }
            Map<UUID, JobSiteLocation> sites = assignments.jobSiteLocations(all.stream().map(hours -> hours.siteId)
                    .filter(Objects::nonNull).collect(Collectors.toSet()));
            Map<UUID, ProjectLabel> labels = projects.labels(sites.values().stream()
                    .map(site -> site.project().id()).collect(Collectors.toSet()));
            List<ProjectRow> rows = new ArrayList<>();
            for (SiteHours hours : all) {
                JobSiteLocation site = hours.siteId == null ? null : sites.get(hours.siteId);
                ProjectLabel project = site == null ? null : labels.get(site.project().id());
                if (projectId != null && (project == null || !project.id().equals(projectId))) {
                    continue;
                }
                rows.add(new ProjectRow(project, site, hours));
            }
            rows.sort(Comparator.comparing((ProjectRow row) -> row.project() == null ? null : row.project().name(),
                            Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(row -> row.site() == null ? null : row.site().name(),
                            Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(row -> row.hours().employee.lastName())
                    .thenComparing(row -> row.hours().employee.firstName())
                    .thenComparing(row -> row.hours().employee.employeeNumber()));
            for (ProjectRow row : rows) {
                if (!sink.wantsMore()) {
                    return;
                }
                SiteHours hours = row.hours();
                sink.row(Arrays.asList(row.project() == null ? null : row.project().code(),
                        row.project() == null ? null : row.project().name(),
                        row.site() == null ? null : row.site().name(), hours.employee.employeeNumber(),
                        hours.employee.displayName(), name(hours.team), filter.from().toString(),
                        filter.to().toString(), hours.sessions, hours.days.size(), hours.worked, hours.breaks));
            }
            sink.flush();
        });
    }

    /**
     * Per employee, the hours, overtime and absence days of the days whose week the approval filter lets through,
     * with how many weeks of the period are approved.
     */
    PreparedReport payrollPreparation(TimesheetSummaryFilter filter, @Nullable ReportApproval requested) {
        ReportApproval approval = approvalOrDefault(requested);
        Page<EmployeeInfo> first = summaries.employees(filter, PageRequest.of(0, PAGE_SIZE));
        return new PreparedReport(ReportKey.PAYROLL_PREPARATION,
                baseName(ReportKey.PAYROLL_PREPARATION, null, filter),
                ReportCatalog.columns(ReportKey.PAYROLL_PREPARATION), first.getTotalElements(), sink -> {
            Page<EmployeeInfo> page = first;
            while (true) {
                List<UUID> ids = page.getContent().stream().map(EmployeeInfo::id).toList();
                Map<UUID, IdName> teamsOf = teams.teamsOf(ids);
                Map<UUID, Map<LocalDate, WeekReviewStatus>> weeks = approvals.statuses(ids, filter.from(),
                        filter.to());
                for (EmployeeInfo employee : page) {
                    if (!sink.wantsMore()) {
                        return;
                    }
                    sink.row(payrollRow(employee, teamsOf.get(employee.id()), filter, approval,
                            weeks.get(employee.id())));
                }
                sink.flush();
                if (!page.hasNext() || !sink.wantsMore()) {
                    return;
                }
                page = summaries.employees(filter, page.nextPageable());
            }
        });
    }

    private List<@Nullable Object> payrollRow(EmployeeInfo employee, @Nullable IdName team,
                                              TimesheetSummaryFilter filter, ReportApproval approval,
                                              Map<LocalDate, WeekReviewStatus> weeks) {
        LocalDate today = employee.today(clock);
        List<Day> included = new ArrayList<>();
        int excludedDays = 0;
        for (Day day : timesheets.periodDays(employee, filter.from(), filter.to())) {
            WeekReviewStatus status = weeks.getOrDefault(monday(day), WeekReviewStatus.NOT_REVIEWED);
            if (included(approval, status, monday(day), today)) {
                included.add(day);
            } else {
                excludedDays++;
            }
        }
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(included);
        Map<LeaveType, Integer> leaveDays = new EnumMap<>(LeaveType.class);
        int holidays = 0;
        for (Day day : included) {
            LeaveEntry leave = day.leave();
            if (leave != null && leave.status() == LeaveRequestStatus.APPROVED) {
                leaveDays.merge(leave.type(), 1, Integer::sum);
            }
            if (day.dayType() == DayType.HOLIDAY) {
                holidays++;
            }
        }
        long approved = weeks.values().stream().filter(status -> status == WeekReviewStatus.APPROVED).count();
        String approvalStatus = approved == weeks.size() ? "APPROVED" : approved == 0 ? "NOT_APPROVED"
                : "PARTLY_APPROVED";
        return Arrays.asList(employee.employeeNumber(), employee.displayName(), name(team), filter.from().toString(),
                filter.to().toString(), totals.targetMinutes(), totals.workedMinutes(), totals.creditedMinutes(),
                totals.overtimeMinutes(), leaveDays.getOrDefault(LeaveType.ANNUAL, 0),
                leaveDays.getOrDefault(LeaveType.SICK, 0), leaveDays.getOrDefault(LeaveType.UNPAID, 0),
                leaveDays.getOrDefault(LeaveType.OTHER, 0), holidays, excludedDays, (int) approved, weeks.size(),
                approvalStatus);
    }

    /** Pages through the employees of the filter and hands each one's days to {@code rows}, as one group. */
    private PreparedReport perEmployee(ReportKey key, TimesheetSummaryFilter filter, EmployeeRows rows) {
        Page<EmployeeInfo> first = summaries.employees(filter, PageRequest.of(0, PAGE_SIZE));
        return new PreparedReport(key, baseName(key, null, filter), ReportCatalog.columns(key), null, sink -> {
            Page<EmployeeInfo> page = first;
            while (true) {
                Map<UUID, IdName> teamsOf = teams.teamsOf(page.getContent().stream().map(EmployeeInfo::id).toList());
                for (EmployeeInfo employee : page) {
                    if (!sink.wantsMore()) {
                        return;
                    }
                    sink.group(employee.employeeNumber() + " " + employee.displayName());
                    rows.write(sink, employee, teamsOf.get(employee.id()),
                            timesheets.periodDays(employee, filter.from(), filter.to()));
                }
                sink.flush();
                if (!page.hasNext() || !sink.wantsMore()) {
                    return;
                }
                page = summaries.employees(filter, page.nextPageable());
            }
        });
    }

    private Map<LocalDate, WeekReviewStatus> weekStatuses(EmployeeInfo employee, TimesheetSummaryFilter filter) {
        return approvals.statuses(List.of(employee.id()), filter.from(), filter.to()).get(employee.id());
    }

    /** Whether a day of the week starting {@code monday} is in a report run with the approval filter. */
    static boolean included(ReportApproval approval, WeekReviewStatus status, LocalDate monday, LocalDate today) {
        return switch (approval) {
            case ALL_RECORDED -> true;
            case APPROVED_ONLY -> status == WeekReviewStatus.APPROVED;
            case APPROVED_AND_WAITING -> status == WeekReviewStatus.APPROVED || today.isAfter(monday.plusDays(6));
        };
    }

    static ReportApproval approvalOrDefault(@Nullable ReportApproval approval) {
        return approval == null ? ReportApproval.APPROVED_ONLY : approval;
    }

    /**
     * Per ISO week of the period, the review status of the filter's employees and how many of their weeks the
     * approval option includes, by the same rule (and each employee's today) as the reports. A week has ended once
     * its Sunday is over in the company time zone.
     */
    ReportApprovalWeeks approvalWeeks(TimesheetSummaryFilter filter, @Nullable ReportApproval requested) {
        ReportApproval approval = approvalOrDefault(requested);
        Page<EmployeeInfo> page = summaries.employees(filter, PageRequest.of(0, PAGE_SIZE));
        Map<LocalDate, WeekTally> tallies = new TreeMap<>();
        LocalDate lastMonday = filter.to().with(DayOfWeek.MONDAY);
        for (LocalDate monday = filter.from().with(DayOfWeek.MONDAY); !monday.isAfter(lastMonday);
             monday = monday.plusWeeks(1)) {
            tallies.put(monday, new WeekTally());
        }
        while (true) {
            Map<UUID, Map<LocalDate, WeekReviewStatus>> statuses = approvals.statuses(
                    page.getContent().stream().map(EmployeeInfo::id).toList(), filter.from(), filter.to());
            for (EmployeeInfo employee : page) {
                LocalDate today = employee.today(clock);
                Map<LocalDate, WeekReviewStatus> weeks = statuses.get(employee.id());
                tallies.forEach((monday, tally) -> {
                    WeekReviewStatus status = weeks.getOrDefault(monday, WeekReviewStatus.NOT_REVIEWED);
                    tally.add(status, included(approval, status, monday, today));
                });
            }
            if (!page.hasNext()) {
                break;
            }
            page = summaries.employees(filter, page.nextPageable());
        }
        LocalDate companyToday = LocalDate.now(clock.withZone(ZoneId.of(settings.profile().defaultTimeZone())));
        List<ReportApprovalWeeks.Week> weeks = new ArrayList<>();
        long approved = 0;
        long included = 0;
        for (Map.Entry<LocalDate, WeekTally> entry : tallies.entrySet()) {
            LocalDate monday = entry.getKey();
            LocalDate sunday = monday.plusDays(6);
            WeekTally tally = entry.getValue();
            approved += tally.approved;
            included += tally.included;
            weeks.add(new ReportApprovalWeeks.Week(week(monday), monday,
                    monday.isBefore(filter.from()) ? filter.from() : monday,
                    sunday.isAfter(filter.to()) ? filter.to() : sunday, companyToday.isAfter(sunday),
                    tally.status(), tally.timesheets, tally.approved, tally.reopened, tally.clarificationRequested,
                    tally.notReviewed, tally.included, tally.inclusion()));
        }
        return new ReportApprovalWeeks(approval, page.getTotalElements(),
                page.getTotalElements() * tallies.size(), approved, included, weeks);
    }

    /** The review statuses of one week over a report's employees. */
    private static final class WeekTally {
        private int timesheets;
        private int approved;
        private int reopened;
        private int clarificationRequested;
        private int notReviewed;
        private int included;

        void add(WeekReviewStatus status, boolean includedInReport) {
            timesheets++;
            switch (status) {
                case APPROVED -> approved++;
                case REOPENED -> reopened++;
                case CLARIFICATION_REQUESTED -> clarificationRequested++;
                case NOT_REVIEWED -> notReviewed++;
            }
            if (includedInReport) {
                included++;
            }
        }

        ReportWeekStatus status() {
            if (timesheets > 0 && approved == timesheets) {
                return ReportWeekStatus.APPROVED;
            }
            return approved == 0 ? ReportWeekStatus.NOT_APPROVED : ReportWeekStatus.PARTLY_APPROVED;
        }

        ReportWeekInclusion inclusion() {
            if (timesheets > 0 && included == timesheets) {
                return ReportWeekInclusion.INCLUDED;
            }
            return included == 0 ? ReportWeekInclusion.EXCLUDED : ReportWeekInclusion.PARTLY_INCLUDED;
        }
    }

    private static LocalDate monday(Day day) {
        return day.date().with(DayOfWeek.MONDAY);
    }

    private static String baseName(ReportKey key, @Nullable String qualifier, TimesheetSummaryFilter filter) {
        return ReportCatalog.baseName(key, qualifier, filter.from(), filter.to(), null);
    }

    /** ISO week of a date, e.g. {@code 2026-W47}. */
    static String week(LocalDate date) {
        return ReportCatalog.week(date);
    }

    private static @Nullable String approvedLeave(Day day) {
        LeaveEntry leave = day.leave();
        return leave != null && leave.status() == LeaveRequestStatus.APPROVED ? leave.type().name() : null;
    }

    private static @Nullable String statuses(Day day) {
        return day.statuses().isEmpty() ? null
                : day.statuses().stream().map(DayStatus::name).collect(Collectors.joining(","));
    }

    private static @Nullable String name(@Nullable IdName ref) {
        return ref == null ? null : ref.name();
    }

    private static @Nullable String local(@Nullable Instant instant, ZoneId zone) {
        return instant == null ? null : LOCAL_TIME.format(instant.atZone(zone));
    }

    /** Sums of one team; employees counts the people whose figures it holds. */
    private static final class TeamTotals {
        private final @Nullable IdName team;
        private int employees;
        private long target;
        private long worked;
        private long credited;
        private long breaks;
        private long overtime;
        private long missing;
        private long workedDays;

        TeamTotals(@Nullable IdName team) {
            this.team = team;
        }

        void add(PeriodSummary figures) {
            employees++;
            target += figures.totals().targetMinutes();
            worked += figures.totals().workedMinutes();
            credited += figures.totals().creditedMinutes();
            breaks += figures.totals().breakMinutes();
            overtime += figures.totals().overtimeMinutes();
            missing += figures.checks().missingMinutes();
            workedDays += figures.totals().workedDays();
        }
    }

    /** One employee's sessions at one job site (or without one). */
    private static final class SiteHours {
        private final EmployeeInfo employee;
        private final @Nullable IdName team;
        private final @Nullable UUID siteId;
        private final Set<LocalDate> days = new HashSet<>();
        private int sessions;
        private long worked;
        private long breaks;

        SiteHours(EmployeeInfo employee, @Nullable IdName team, @Nullable UUID siteId) {
            this.employee = employee;
            this.team = team;
            this.siteId = siteId;
        }

        void add(SessionResult result, LocalDate date) {
            sessions++;
            days.add(date);
            worked += result.workedMinutes();
            breaks += result.breakMinutes();
        }
    }

    private record ProjectRow(@Nullable ProjectLabel project, @Nullable JobSiteLocation site, SiteHours hours) {
    }
}
