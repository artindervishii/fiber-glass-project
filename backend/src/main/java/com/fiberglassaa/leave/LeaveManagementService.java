package com.fiberglassaa.leave;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.LeaveRequestDecided;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeaveDecisionRequest;
import com.fiberglassaa.leave.api.LeaveRequestResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.leave.api.UpdateLeaveBalanceRequest;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Leave review and balances for supervisors and HR (the future dashboard). Reading needs leave.read.* in
 * scope, deciding leave.approve.* and editing balances leave.balances.manage.*; nobody decides their own
 * requests or edits their own balance.
 */
@Service
public class LeaveManagementService {

    private static final Set<String> SORTABLE = Set.of("submittedAt", "startDate", "endDate", "status");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "submittedAt");
    /** Stand-in for "no ID" in queries, so JPQL never compares with null or an empty list. */
    private static final UUID NO_ID = new UUID(0, 0);

    private final LeaveRequestRepository requests;
    private final LeaveBalanceRepository balanceRows;
    private final LeaveBalances balances;
    private final LeaveResponses responses;
    private final LeaveLocks locks;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final LeaveStaffingService staffing;
    private final CompanySettingsService settings;
    private final Clock clock;

    public LeaveManagementService(LeaveRequestRepository requests, LeaveBalanceRepository balanceRows,
                                  LeaveBalances balances, LeaveResponses responses, LeaveLocks locks,
                                  EmployeeDirectory employees, TeamDirectory teams, AccessScope accessScope,
                                  CurrentUserProvider currentUser, ApplicationEventPublisher events,
                                  AuditService audit, LeaveStaffingService staffing,
                                  CompanySettingsService settings, Clock clock) {
        this.requests = requests;
        this.balanceRows = balanceRows;
        this.balances = balances;
        this.responses = responses;
        this.locks = locks;
        this.employees = employees;
        this.teams = teams;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.events = events;
        this.audit = audit;
        this.staffing = staffing;
        this.settings = settings;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<LeaveRequestResponse> list(@Nullable LeaveRequestStatus status, @Nullable LeaveType type,
                                                   @Nullable UUID employeeId, @Nullable UUID teamId,
                                                   @Nullable LocalDate from, @Nullable LocalDate to,
                                                   Pageable pageable) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.LEAVE_READ);
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        if (filter.isEmpty()) {
            return LeaveService.page(Page.empty(page), List.of());
        }
        // Optional employee and team filters narrow the caller's scope further.
        Set<UUID> wanted = null;
        if (teamId != null) {
            wanted = new HashSet<>(teams.membersOf(List.of(teamId)));
        }
        if (employeeId != null) {
            wanted = wanted == null || wanted.contains(employeeId) ? Set.of(employeeId) : Set.of();
        }
        Page<LeaveRequest> result = requests.search(filter.all(), withPlaceholder(filter.employeeIds()),
                filter.excludedEmployeeId() != null ? filter.excludedEmployeeId() : NO_ID, wanted != null,
                withPlaceholder(wanted == null ? Set.of() : wanted), status, type, from, to, page);
        return LeaveService.page(result, responses.many(result.getContent()));
    }

    @Transactional(readOnly = true)
    public LeaveRequestResponse get(UUID leaveRequestId) {
        LeaveRequest leave = load(leaveRequestId);
        accessScope.require(ScopedPermission.LEAVE_READ, leave.getEmployeeId());
        return responses.one(leave);
    }

    @Transactional
    public LeaveRequestResponse approve(UUID leaveRequestId, LeaveDecisionRequest request) {
        return decide(leaveRequestId, LeaveRequestStatus.APPROVED, request);
    }

    @Transactional
    public LeaveRequestResponse reject(UUID leaveRequestId, LeaveDecisionRequest request) {
        return decide(leaveRequestId, LeaveRequestStatus.REJECTED, request);
    }

    @Transactional(readOnly = true)
    public LeaveBalanceResponse balance(UUID employeeId, int year) {
        LeaveService.requireYear(year, "year");
        accessScope.require(ScopedPermission.LEAVE_READ, employeeId);
        return balances.response(employeeId, year, employees.get(employeeId).today(clock));
    }

    @Transactional
    public LeaveBalanceResponse updateBalance(UUID employeeId, int year, UpdateLeaveBalanceRequest request) {
        LeaveService.requireYear(year, "year");
        accessScope.require(ScopedPermission.LEAVE_BALANCES_MANAGE, employeeId);
        locks.lockEmployee(employeeId);
        employees.get(employeeId);
        Instant now = clock.instant();
        Optional<LeaveBalance> stored = balanceRows.findByEmployeeIdAndYear(employeeId, year);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("year", year);
        if (stored.isPresent()) {
            LeaveBalance row = stored.get();
            Versions.require(row.getVersion(), request.version());
            details.put("entitlementDaysBefore", row.getEntitlementDays());
            details.put("carriedOverDaysBefore", row.getCarriedOverDays());
            row.update(request.entitlementDays(), request.carriedOverDays(), now);
        } else {
            if (request.version() != null && request.version() != 0L) {
                throw ApiException.conflict("The resource was changed by someone else. Reload it.");
            }
            balanceRows.save(new LeaveBalance(employeeId, year, request.entitlementDays(), request.carriedOverDays(), now));
        }
        balanceRows.flush();
        details.put("entitlementDays", request.entitlementDays());
        details.put("carriedOverDays", request.carriedOverDays());
        if (request.note() != null && !request.note().isBlank()) {
            details.put("note", request.note().strip());
        }
        audit.record("LEAVE_BALANCE_UPDATED", "LEAVE_BALANCE", stored.map(LeaveBalance::getId).orElse(null),
                employeeId, details);
        return balances.response(employeeId, year, employees.get(employeeId).today(clock));
    }

    private LeaveRequestResponse decide(UUID leaveRequestId, LeaveRequestStatus decision, LeaveDecisionRequest request) {
        LeaveRequest leave = load(leaveRequestId);
        accessScope.require(ScopedPermission.LEAVE_APPROVE, leave.getEmployeeId());
        locks.lockEmployee(leave.getEmployeeId());
        if (leave.getStatus() != LeaveRequestStatus.PENDING) {
            throw ApiException.conflict("The leave request is no longer pending.");
        }
        Instant now = clock.instant();
        String response = request.response() == null || request.response().isBlank() ? null : request.response().strip();
        String overrideReason = request.overrideReason() == null || request.overrideReason().isBlank() ? null
                : request.overrideReason().strip();
        long daysBelowMinimum = 0;
        if (decision == LeaveRequestStatus.APPROVED && settings.staffingWarning()) {
            daysBelowMinimum = staffing.staffing(leave).days().stream()
                    .filter(StaffingCalculator.RequestDay::belowMinimum).count();
            if (daysBelowMinimum > 0 && overrideReason == null) {
                throw ApiException.invalidField("overrideReason", FieldErrorCode.REQUIRED);
            }
        }
        leave.decide(decision, accessScope.currentUserId(), currentUser.current().employeeId(), response, now);
        requests.flush();
        Decision outcome = decision == LeaveRequestStatus.APPROVED ? Decision.APPROVED : Decision.REJECTED;
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("requestNumber", leave.getRequestNumber());
        details.put("type", leave.getType());
        details.put("workingDays", leave.getWorkingDays());
        if (daysBelowMinimum > 0) {
            details.put("daysBelowMinimumCrew", daysBelowMinimum);
            details.put("staffingOverrideReason", overrideReason);
        }
        audit.record("LEAVE_REQUEST_" + outcome.name(), "LEAVE_REQUEST", leave.getId(), leave.getEmployeeId(),
                details);
        events.publishEvent(new LeaveRequestDecided(leave.getId(), leave.getEmployeeId(), outcome, now));
        return responses.one(leave);
    }

    private LeaveRequest load(UUID leaveRequestId) {
        return requests.findById(leaveRequestId).orElseThrow(() -> ApiException.notFound("Leave request not found."));
    }

    private static Set<UUID> withPlaceholder(Set<UUID> ids) {
        return ids.isEmpty() ? Set.of(NO_ID) : ids;
    }
}
