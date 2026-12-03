package com.fiberglassaa.weekreview;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.WeekClarificationRequested;
import com.fiberglassaa.common.events.WeekReviewApproved;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.EmployeeQuery;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.timesheet.TimesheetService;
import com.fiberglassaa.timesheet.TimesheetService.WeekView;
import com.fiberglassaa.weekreview.api.ApproveWeekRequest;
import com.fiberglassaa.weekreview.api.RequestWeekClarificationRequest;
import com.fiberglassaa.weekreview.api.WeekReviewAction;
import com.fiberglassaa.weekreview.api.WeekReviewHistoryEntry;
import com.fiberglassaa.weekreview.api.WeekReviewOverview;
import com.fiberglassaa.weekreview.api.WeekReviewResponse;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Weekly hours review. Reading needs timesheets.read (team/all), deciding timesheets.approve for the employee, never
 * on one's own week. A week is approved or questioned as a whole; nothing is locked by either.
 */
@Service
public class WeekReviewService {

    /** Employees read per query when a filter needs everyone in scope (status filter, overview). */
    private static final int BATCH = 500;

    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final TimesheetService timesheets;
    private final WeekReviewRepository reviews;
    private final WeekReviewStepRepository steps;
    private final CompanySettingsService settings;
    private final AuditService audit;
    private final ApplicationEventPublisher publisher;
    private final Clock clock;

    WeekReviewService(AccessScope accessScope, CurrentUserProvider currentUser, EmployeeDirectory employees,
                      TeamDirectory teams,
                      TimesheetService timesheets, WeekReviewRepository reviews, WeekReviewStepRepository steps,
                      CompanySettingsService settings, AuditService audit, ApplicationEventPublisher publisher,
                      Clock clock) {
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.employees = employees;
        this.teams = teams;
        this.timesheets = timesheets;
        this.reviews = reviews;
        this.steps = steps;
        this.settings = settings;
        this.audit = audit;
        this.publisher = publisher;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<WeekReviewResponse> list(LocalDate weekStart, @Nullable UUID teamId,
                                                 @Nullable WeekReviewStatus status, @Nullable String search,
                                                 Pageable pageable) {
        requireMonday(weekStart);
        EmployeeQuery query = query(weekStart, teamId, search);
        if (status != null) {
            query = withStatus(query, weekStart, status);
        }
        Page<EmployeeInfo> page = employees.search(query, pageable);
        List<WeekReviewResponse> rows = responses(page.getContent(), weekStart);
        return PageResponse.of(new PageImpl<>(rows, page.getPageable(), page.getTotalElements()));
    }

    /** Tab counts and totals of the week for everyone the list would show with these filters. */
    @Transactional(readOnly = true)
    public WeekReviewOverview overview(LocalDate weekStart, @Nullable UUID teamId, @Nullable String search) {
        requireMonday(weekStart);
        List<EmployeeInfo> everyone = all(query(weekStart, teamId, search));
        Map<UUID, WeekReview> byEmployee = reviewsOf(everyone, weekStart);
        Map<UUID, WeekView> weeks = everyone.isEmpty() ? Map.of() : timesheets.weekViews(everyone, weekStart);
        int notReviewed = 0;
        int approved = 0;
        int questioned = 0;
        int reopened = 0;
        int ready = 0;
        int target = 0;
        int worked = 0;
        int credited = 0;
        int breaks = 0;
        int overtime = 0;
        int withOvertime = 0;
        int missing = 0;
        int incomplete = 0;
        int workedDays = 0;
        int withPendingCorrections = 0;
        for (EmployeeInfo employee : everyone) {
            WeekReviewStatus status = statusOf(byEmployee.get(employee.id()));
            WeekView week = Objects.requireNonNull(weeks.get(employee.id()));
            boolean pending = week.checks().correctionPendingDays() > 0;
            switch (status) {
                case NOT_REVIEWED -> notReviewed++;
                case APPROVED -> approved++;
                case CLARIFICATION_REQUESTED -> questioned++;
                case REOPENED -> reopened++;
            }
            if ((status == WeekReviewStatus.NOT_REVIEWED || status == WeekReviewStatus.REOPENED) && !pending) {
                ready++;
            }
            target += week.totals().targetMinutes();
            worked += week.totals().workedMinutes();
            credited += week.totals().creditedMinutes();
            breaks += week.totals().breakMinutes();
            overtime += week.totals().overtimeMinutes();
            withOvertime += week.totals().overtimeMinutes() > 0 ? 1 : 0;
            missing += week.checks().missingMinutes();
            incomplete += week.checks().incompleteDays();
            workedDays += week.totals().workedDays();
            withPendingCorrections += pending ? 1 : 0;
        }
        LocalDate companyToday = LocalDate.now(clock.withZone(ZoneId.of(settings.profile().defaultTimeZone())));
        return new WeekReviewOverview(weekStart, weekStart.plusDays(6), companyToday.isAfter(weekStart.plusDays(6)),
                everyone.size(), notReviewed, approved, questioned, reopened, ready, target, worked, credited, breaks,
                overtime, withOvertime, missing, incomplete, workedDays, withPendingCorrections);
    }

    @Transactional(readOnly = true)
    public WeekReviewResponse get(UUID employeeId, LocalDate weekStart) {
        requireMonday(weekStart);
        accessScope.require(ScopedPermission.TIMESHEETS_READ, employeeId);
        EmployeeInfo employee = employees.find(employeeId)
                .orElseThrow(() -> ApiException.notFound("Employee not found."));
        return responses(List.of(employee), weekStart).getFirst();
    }

    /**
     * Approves the week. CONFLICT when it is already approved, when the version is stale, or while a time
     * correction for one of its days is pending; VALIDATION_FAILED for weeks that have not started.
     */
    @Transactional
    public WeekReviewResponse approve(UUID employeeId, LocalDate weekStart, ApproveWeekRequest request) {
        EmployeeInfo employee = decidable(employeeId, weekStart);
        WeekView week = timesheets.weekViews(List.of(employee), weekStart).get(employeeId);
        if (Objects.requireNonNull(week).checks().correctionPendingDays() > 0) {
            throw ApiException.conflict("A time correction for this week is still pending.");
        }
        @Nullable WeekReview review = reviews.findForUpdate(employeeId, weekStart).orElse(null);
        requireVersion(review, request.version());
        if (review != null && review.getStatus() == WeekReviewStatus.APPROVED) {
            throw ApiException.conflict("The week is already approved.");
        }
        String note = blankToNull(request.note());
        WeekReview saved = decide(review, employeeId, weekStart, WeekReviewStatus.APPROVED, WeekReviewAction.APPROVED,
                note);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("weekStart", weekStart.toString());
        details.put("workedMinutes", week.totals().workedMinutes());
        details.put("targetMinutes", week.totals().targetMinutes());
        details.put("overtimeMinutes", week.totals().overtimeMinutes());
        audit.record("WEEK_APPROVED", "WEEK_REVIEW", saved.getId(), employeeId, details);
        publisher.publishEvent(new WeekReviewApproved(employeeId, weekStart));
        return responses(List.of(employee), weekStart).getFirst();
    }

    /** Asks the employee about the week; they see the question in the app. CONFLICT when the version is stale. */
    @Transactional
    public WeekReviewResponse requestClarification(UUID employeeId, LocalDate weekStart,
                                                   RequestWeekClarificationRequest request) {
        EmployeeInfo employee = decidable(employeeId, weekStart);
        @Nullable WeekReview review = reviews.findForUpdate(employeeId, weekStart).orElse(null);
        requireVersion(review, request.version());
        String message = request.message().strip();
        WeekReview saved = decide(review, employeeId, weekStart, WeekReviewStatus.CLARIFICATION_REQUESTED,
                WeekReviewAction.CLARIFICATION_REQUESTED, message);
        UUID questionId = latestStepId(saved);
        audit.record("WEEK_CLARIFICATION_REQUESTED", "WEEK_REVIEW", saved.getId(), employeeId,
                Map.of("weekStart", weekStart.toString()));
        publisher.publishEvent(new WeekClarificationRequested(questionId, employeeId, weekStart, message,
                accessScope.currentUserId()));
        return responses(List.of(employee), weekStart).getFirst();
    }

    private WeekReview decide(@Nullable WeekReview review, UUID employeeId, LocalDate weekStart,
                              WeekReviewStatus status, WeekReviewAction action, @Nullable String message) {
        Instant now = clock.instant();
        UUID reviewer = accessScope.currentUserId();
        WeekReview saved;
        if (review == null) {
            try {
                saved = reviews.saveAndFlush(new WeekReview(employeeId, weekStart, status, reviewer, message, now));
            } catch (DataIntegrityViolationException ex) {
                throw ApiException.conflict("The week was reviewed by someone else at the same time. Reload it.");
            }
        } else {
            review.decide(status, reviewer, message, now);
            saved = reviews.saveAndFlush(review);
        }
        steps.saveAndFlush(new WeekReviewStep(saved.getId(), action, now, reviewer, message, null));
        return saved;
    }

    private UUID latestStepId(WeekReview review) {
        List<WeekReviewStep> history = steps.findByWeekReviewIdInOrderByOccurredAtAscIdAsc(List.of(review.getId()));
        return history.getLast().getId();
    }

    /** The employee the caller may decide on for a week that has started. */
    private EmployeeInfo decidable(UUID employeeId, LocalDate weekStart) {
        requireMonday(weekStart);
        accessScope.require(ScopedPermission.TIMESHEETS_APPROVE, employeeId);
        if (employeeId.equals(currentUser.current().employeeId())) {
            throw ApiException.forbidden();
        }
        EmployeeInfo employee = employees.find(employeeId)
                .orElseThrow(() -> ApiException.notFound("Employee not found."));
        if (employee.today(clock).isBefore(weekStart)) {
            throw ApiException.invalidField("weekStart", FieldErrorCode.NOT_ALLOWED);
        }
        return employee;
    }

    private static void requireVersion(@Nullable WeekReview review, @Nullable Long expected) {
        if (expected != null && expected != versionOf(review)) {
            throw ApiException.conflict("The week's review changed since it was read. Reload it.");
        }
    }

    /** 0 while nobody reviewed the week; afterwards one more than the stored version, so it moves on every step. */
    private static long versionOf(@Nullable WeekReview review) {
        return review == null ? 0 : review.getVersion() + 1;
    }

    private static WeekReviewStatus statusOf(@Nullable WeekReview review) {
        return review == null ? WeekReviewStatus.NOT_REVIEWED : review.getStatus();
    }

    private EmployeeQuery query(LocalDate weekStart, @Nullable UUID teamId, @Nullable String search) {
        Scope scope = accessScope.scopeOf(ScopedPermission.TIMESHEETS_READ).orElse(Scope.SELF);
        if (scope == Scope.SELF) {
            throw ApiException.forbidden();
        }
        EmployeeFilter visible = accessScope.filterFor(ScopedPermission.TIMESHEETS_READ);
        Set<UUID> only = teamId == null ? null : new HashSet<>(teams.membersOf(List.of(teamId)));
        return new EmployeeQuery(visible, only, null, search, weekStart, weekStart.plusDays(6));
    }

    /** Narrows the query to the employees whose week has the status (NOT_REVIEWED: those without a review). */
    private EmployeeQuery withStatus(EmployeeQuery query, LocalDate weekStart, WeekReviewStatus status) {
        Set<UUID> matching;
        if (status == WeekReviewStatus.NOT_REVIEWED) {
            Set<UUID> reviewed = new HashSet<>(reviews.findReviewedEmployeeIds(weekStart));
            matching = all(query).stream().map(EmployeeInfo::id).filter(id -> !reviewed.contains(id))
                    .collect(Collectors.toSet());
        } else {
            matching = new HashSet<>(reviews.findEmployeeIds(weekStart, status));
            if (query.onlyIds() != null) {
                matching.retainAll(query.onlyIds());
            }
        }
        return new EmployeeQuery(query.scope(), matching, query.active(), query.search(), query.employedFrom(),
                query.employedTo());
    }

    private List<EmployeeInfo> all(EmployeeQuery query) {
        List<EmployeeInfo> result = new ArrayList<>();
        for (int page = 0; ; page++) {
            Page<EmployeeInfo> found = employees.search(query, PageRequest.of(page, BATCH));
            result.addAll(found.getContent());
            if (!found.hasNext()) {
                return result;
            }
        }
    }

    private Map<UUID, WeekReview> reviewsOf(Collection<EmployeeInfo> list, LocalDate weekStart) {
        if (list.isEmpty()) {
            return Map.of();
        }
        return reviews.findByWeekStartAndEmployeeIdIn(weekStart, list.stream().map(EmployeeInfo::id).toList())
                .stream().collect(Collectors.toMap(WeekReview::getEmployeeId, Function.identity()));
    }

    private List<WeekReviewResponse> responses(List<EmployeeInfo> list, LocalDate weekStart) {
        if (list.isEmpty()) {
            return List.of();
        }
        Map<UUID, WeekReview> byEmployee = reviewsOf(list, weekStart);
        Map<UUID, List<WeekReviewStep>> history = new LinkedHashMap<>();
        Set<UUID> users = new HashSet<>();
        if (!byEmployee.isEmpty()) {
            Map<UUID, UUID> employeeByReview = byEmployee.values().stream()
                    .collect(Collectors.toMap(WeekReview::getId, WeekReview::getEmployeeId));
            for (WeekReviewStep step : steps.findByWeekReviewIdInOrderByOccurredAtAscIdAsc(employeeByReview.keySet())) {
                history.computeIfAbsent(employeeByReview.get(step.getWeekReviewId()), id -> new ArrayList<>()).add(step);
                if (step.getByUserId() != null) {
                    users.add(step.getByUserId());
                }
            }
        }
        Map<UUID, String> names = users.isEmpty() ? Map.of() : employees.actorNames(users);
        Map<UUID, WeekView> weeks = timesheets.weekViews(list, weekStart);
        Map<UUID, IdName> teamsOf = teams.teamsOf(list.stream().map(EmployeeInfo::id).toList());
        return list.stream().map(employee -> response(employee, weekStart, byEmployee.get(employee.id()),
                history.getOrDefault(employee.id(), List.of()), names, Objects.requireNonNull(weeks.get(employee.id())),
                teamsOf.get(employee.id()))).toList();
    }

    private WeekReviewResponse response(EmployeeInfo employee, LocalDate weekStart, @Nullable WeekReview review,
                                        List<WeekReviewStep> history, Map<UUID, String> names, WeekView week,
                                        @Nullable IdName team) {
        LocalDate weekEnd = weekStart.plusDays(6);
        List<WeekReviewHistoryEntry> entries = history.stream()
                .map(step -> new WeekReviewHistoryEntry(step.getAction(), step.getOccurredAt(), step.getByUserId(),
                        step.getByUserId() == null ? null : names.get(step.getByUserId()), step.getMessage(),
                        step.getReopenReason()))
                .toList();
        UUID reviewer = review == null ? null : review.getReviewedByUserId();
        boolean reopened = review != null && review.getStatus() == WeekReviewStatus.REOPENED;
        return new WeekReviewResponse(employee.toRef(), weekStart, weekEnd, statusOf(review),
                review == null ? null : review.getReviewedAt(), reviewer,
                reviewer == null ? null : names.get(reviewer), review == null ? null : review.getMessage(),
                reopened ? review.getReopenedAt() : null, reopened ? review.getReopenReason() : null, entries,
                versionOf(review), team, employee.today(clock).isAfter(weekEnd), week.days(),
                week.totals().targetMinutes(), week.totals().workedMinutes(), week.totals().creditedMinutes(),
                week.totals().breakMinutes(), week.totals().overtimeMinutes(), week.checks().missingMinutes(),
                week.checks().correctionPendingDays(), week.checks().openIssueDays());
    }

    private static void requireMonday(LocalDate weekStart) {
        if (weekStart.getDayOfWeek() != DayOfWeek.MONDAY) {
            throw ApiException.invalidField("weekStart", FieldErrorCode.INVALID);
        }
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
