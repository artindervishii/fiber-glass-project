package com.fiberglassaa.leave;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.LeaveRequestCancelled;
import com.fiberglassaa.common.events.LeaveRequestSubmitted;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.documents.DocumentService;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.LeaveDayCalculator.Plan;
import com.fiberglassaa.leave.LeaveDayCalculator.RangeDays;
import com.fiberglassaa.leave.api.AttachDocumentRequest;
import com.fiberglassaa.leave.api.CreateLeaveRequest;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeavePreviewRequest;
import com.fiberglassaa.leave.api.LeavePreviewResponse;
import com.fiberglassaa.leave.api.LeaveRequestResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.leave.api.OverlappingLeave;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.LeavePolicy;
import com.fiberglassaa.scheduling.WorkCalendar;
import com.fiberglassaa.scheduling.WorkCalendarService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Self-service leave: balance, preview, requests, cancellation and attachments of the signed-in employee. */
@Service
public class LeaveService {

    static final List<LeaveRequestStatus> ACTIVE = List.of(LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED);
    /** Longest request: one year of calendar days. */
    static final int MAX_RANGE_DAYS = 366;
    static final int MAX_DOCUMENTS = 10;
    private static final int MIN_YEAR = 2000;
    private static final int MAX_YEAR = 2100;
    private static final Set<String> SORTABLE = Set.of("submittedAt", "startDate");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "submittedAt");

    private final LeaveRequestRepository requests;
    private final LeaveBalances balances;
    private final LeaveResponses responses;
    private final LeaveLocks locks;
    private final DocumentService documents;
    private final EmployeeDirectory employees;
    private final WorkCalendarService workCalendar;
    private final CompanySettingsService companySettings;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public LeaveService(LeaveRequestRepository requests, LeaveBalances balances, LeaveResponses responses,
                        LeaveLocks locks, DocumentService documents, EmployeeDirectory employees,
                        WorkCalendarService workCalendar, CompanySettingsService companySettings,
                        AccessScope accessScope, AuditService audit, ApplicationEventPublisher events,
                        Clock clock) {
        this.requests = requests;
        this.balances = balances;
        this.responses = responses;
        this.locks = locks;
        this.documents = documents;
        this.employees = employees;
        this.workCalendar = workCalendar;
        this.companySettings = companySettings;
        this.accessScope = accessScope;
        this.audit = audit;
        this.events = events;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public LeaveBalanceResponse balance(@Nullable Integer year) {
        EmployeeInfo me = employees.get(selfReader());
        LocalDate today = me.today(clock);
        int selected = year != null ? requireYear(year, "year") : today.getYear();
        return balances.response(me.id(), selected, today);
    }

    @Transactional(readOnly = true)
    public LeavePreviewResponse preview(LeavePreviewRequest request) {
        EmployeeInfo me = employees.get(accessScope.requireSelf(GlobalPermission.LEAVE_REQUEST));
        Draft draft = draft(me, request.type(), request.startDate(), request.endDate());
        List<OverlappingLeave> overlapping = requests.findOverlapping(me.id(), ACTIVE, request.startDate(),
                        request.endDate()).stream()
                .map(r -> new OverlappingLeave(r.getId(), r.getType(), r.getStartDate(), r.getEndDate(), r.getStatus()))
                .toList();
        Plan plan = draft.plan();
        return new LeavePreviewResponse(plan.workingDays().size(), draft.days().excludedDates(), plan.balanceBefore(),
                plan.balanceAfter(), plan.shortfallDays(), plan.shortenedEndDate(), overlapping,
                draft.certificateRequired());
    }

    @Transactional(readOnly = true)
    public PageResponse<LeaveRequestResponse> list(@Nullable LeaveRequestStatus status, @Nullable Integer year,
                                                   Pageable pageable) {
        UUID me = selfReader();
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        LocalDate from = year == null ? null : LocalDate.of(requireYear(year, "year"), 1, 1);
        LocalDate to = year == null ? null : LocalDate.of(year, 12, 31);
        Page<LeaveRequest> result = requests.findOwn(me, status, from, to, page);
        return page(result, responses.many(result.getContent()));
    }

    @Transactional(readOnly = true)
    public LeaveRequestResponse get(UUID leaveRequestId) {
        UUID me = selfReader();
        return responses.one(loadOwn(me, leaveRequestId));
    }

    @Transactional
    public LeaveRequestResponse create(CreateLeaveRequest request) {
        UUID meId = accessScope.requireSelf(GlobalPermission.LEAVE_REQUEST);
        locks.lockEmployee(meId);
        EmployeeInfo me = employees.get(meId);
        Draft draft = draft(me, request.type(), request.startDate(), request.endDate());
        Plan plan = draft.plan();
        if (plan.workingDays().isEmpty()) {
            throw new ApiException(ErrorCode.LEAVE_INVALID_RANGE, "The range has no working days.");
        }
        if (!requests.findOverlapping(meId, ACTIVE, request.startDate(), request.endDate()).isEmpty()) {
            throw new ApiException(ErrorCode.LEAVE_OVERLAP);
        }
        if (plan.shortfallDays() > 0 && !Boolean.TRUE.equals(request.takeShortfallAsUnpaid())) {
            throw new ApiException(ErrorCode.LEAVE_INSUFFICIENT_BALANCE);
        }
        List<UUID> documentIds = request.documentIds() == null ? List.of()
                : List.copyOf(new LinkedHashSet<>(request.documentIds()));
        requireAttachable(meId, documentIds, "documentIds");

        LeavePolicy policy = companySettings.leavePolicy();
        LocalDate dueOn = null;
        if (draft.certificateRequired()) {
            WorkCalendar after = workCalendar.calendarOf(meId, request.endDate(), request.endDate().plusDays(60));
            dueOn = LeaveDayCalculator.certificateDueOn(after, request.endDate(), policy.sickCertificateDueWorkingDays());
        }
        List<LeaveRequestDay> days = new ArrayList<>();
        for (LocalDate day : plan.workingDays()) {
            days.add(new LeaveRequestDay(day, request.type() != LeaveType.UNPAID && !plan.unpaidDays().contains(day)));
        }
        Instant now = clock.instant();
        LeaveRequest leave = new LeaveRequest(locks.nextRequestNumber(me.today(clock).getYear()), meId,
                request.type(), request.startDate(), request.endDate(), days, blankToNull(request.note()),
                draft.certificateRequired(), dueOn, now);
        documentIds.forEach(id -> leave.attach(id, now));
        try {
            requests.saveAndFlush(leave);
        } catch (DataIntegrityViolationException ex) {
            throw overlapOr(ex);
        }
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("requestNumber", leave.getRequestNumber());
        details.put("type", leave.getType());
        details.put("startDate", leave.getStartDate());
        details.put("endDate", leave.getEndDate());
        details.put("workingDays", leave.getWorkingDays());
        details.put("unpaidDays", leave.getUnpaidDays());
        details.put("documentIds", documentIds);
        audit.record("LEAVE_REQUESTED", "LEAVE_REQUEST", leave.getId(), meId, details);
        events.publishEvent(new LeaveRequestSubmitted(leave.getId(), meId, leave.getType().name(),
                leave.getStartDate(), leave.getEndDate(), leave.getWorkingDays(), now));
        return responses.one(leave);
    }

    @Transactional
    public LeaveRequestResponse cancel(UUID leaveRequestId) {
        UUID meId = accessScope.requireSelf(GlobalPermission.LEAVE_REQUEST);
        locks.lockEmployee(meId);
        LeaveRequest leave = loadOwn(meId, leaveRequestId);
        LeaveRequestStatus previous = leave.getStatus();
        if (!LeaveResponses.cancellable(leave, employees.get(meId).today(clock))) {
            throw new ApiException(ErrorCode.LEAVE_NOT_CANCELLABLE);
        }
        Instant now = clock.instant();
        leave.cancel(now);
        requests.flush();
        audit.record("LEAVE_REQUEST_CANCELLED", "LEAVE_REQUEST", leave.getId(), meId,
                Map.of("requestNumber", leave.getRequestNumber(), "previousStatus", previous));
        events.publishEvent(new LeaveRequestCancelled(leave.getId(), meId, now));
        return responses.one(leave);
    }

    @Transactional
    public LeaveRequestResponse attachDocument(UUID leaveRequestId, AttachDocumentRequest request) {
        UUID meId = accessScope.requireSelf(GlobalPermission.LEAVE_REQUEST);
        LeaveRequest leave = loadOwn(meId, leaveRequestId);
        if (leave.getStatus() != LeaveRequestStatus.PENDING && leave.getStatus() != LeaveRequestStatus.APPROVED) {
            throw ApiException.conflict("Documents can only be added to pending or approved requests.");
        }
        if (leave.getDocuments().stream().anyMatch(d -> d.getDocumentId().equals(request.documentId()))) {
            return responses.one(leave);
        }
        if (leave.getDocuments().size() >= MAX_DOCUMENTS) {
            throw ApiException.invalidField("documentId", FieldErrorCode.TOO_LARGE);
        }
        requireAttachable(meId, List.of(request.documentId()), "documentId");
        leave.attach(request.documentId(), clock.instant());
        requests.flush();
        audit.record("LEAVE_DOCUMENT_ATTACHED", "LEAVE_REQUEST", leave.getId(), meId,
                Map.of("documentId", request.documentId()));
        return responses.one(leave);
    }

    /** Range, working days, balance plan and certificate rule of a request that isn't saved yet. */
    private record Draft(RangeDays days, Plan plan, boolean certificateRequired) {
    }

    private Draft draft(EmployeeInfo employee, LeaveType type, LocalDate start, LocalDate end) {
        LocalDate today = employee.today(clock);
        validateRange(start, end, today);
        RangeDays days = LeaveDayCalculator.rangeDays(workCalendar.calendarOf(employee.id(), start, end), start, end);
        Plan plan = LeaveDayCalculator.plan(type, start, days.workingDays(),
                balances.accounts(employee.id(), start.getYear(), end.getYear()), today);
        boolean certificate = LeaveDayCalculator.certificateRequired(type, start, end,
                companySettings.leavePolicy().sickCertificateRequiredFromDay());
        return new Draft(days, plan, certificate);
    }

    /**
     * LEAVE_INVALID_RANGE when the end is before the start, the range is longer than a year, or it reaches
     * outside last year .. next year.
     */
    static void validateRange(LocalDate start, LocalDate end, LocalDate today) {
        if (end.isBefore(start) || ChronoUnit.DAYS.between(start, end) >= MAX_RANGE_DAYS
                || start.getYear() < today.getYear() - 1 || end.getYear() > today.getYear() + 1) {
            throw new ApiException(ErrorCode.LEAVE_INVALID_RANGE);
        }
    }

    private void requireAttachable(UUID employeeId, List<UUID> documentIds, String field) {
        if (documentIds.isEmpty()) {
            return;
        }
        documents.requireOwnedBy(employeeId, documentIds, field);
        if (requests.anyAttached(documentIds)) {
            throw ApiException.conflict("The document is already attached to a leave request.");
        }
    }

    /** The caller's employee ID after checking they may read their own leave. */
    private UUID selfReader() {
        UUID me = accessScope.currentEmployeeId();
        accessScope.require(ScopedPermission.LEAVE_READ, me);
        return me;
    }

    private LeaveRequest loadOwn(UUID employeeId, UUID leaveRequestId) {
        return requests.findByIdAndEmployeeId(leaveRequestId, employeeId)
                .orElseThrow(() -> ApiException.notFound("Leave request not found."));
    }

    static int requireYear(int year, String field) {
        if (year < MIN_YEAR) {
            throw ApiException.invalidField(field, FieldErrorCode.TOO_SMALL);
        }
        if (year > MAX_YEAR) {
            throw ApiException.invalidField(field, FieldErrorCode.TOO_LARGE);
        }
        return year;
    }

    /** Maps the leave constraints a concurrent request can hit to their error codes; anything else stays as is. */
    static RuntimeException overlapOr(DataIntegrityViolationException ex) {
        String message = String.valueOf(ex.getMostSpecificCause().getMessage());
        if (message.contains("ex_leave_requests_no_overlap")) {
            return new ApiException(ErrorCode.LEAVE_OVERLAP);
        }
        if (message.contains("uq_leave_request_documents_document")) {
            return ApiException.conflict("The document is already attached to a leave request.");
        }
        return ex;
    }

    static <T> PageResponse<T> page(Page<?> page, List<T> items) {
        return new PageResponse<>(items, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
