package com.fiberglassaa.leave;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.EmployeeQuery;
import com.fiberglassaa.leave.api.LeaveBalanceAdjustmentRequest;
import com.fiberglassaa.leave.api.LeaveBalanceAdjustmentResponse;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeaveBalanceRow;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Leave balances across employees for the dashboard, and HR adjustments of a year's balance. */
@Service
public class LeaveBalanceAdminService {

    private final LeaveBalances balances;
    private final LeaveBalanceRepository balanceRows;
    private final LeaveBalanceAdjustmentRepository adjustments;
    private final LeaveLocks locks;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public LeaveBalanceAdminService(LeaveBalances balances, LeaveBalanceRepository balanceRows,
                                    LeaveBalanceAdjustmentRepository adjustments, LeaveLocks locks,
                                    EmployeeDirectory employees, TeamDirectory teams, AccessScope accessScope,
                                    AuditService audit, Clock clock) {
        this.balances = balances;
        this.balanceRows = balanceRows;
        this.adjustments = adjustments;
        this.locks = locks;
        this.employees = employees;
        this.teams = teams;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    /** Balances of the employees in the caller's leave.read scope (team or all) who are employed in the year. */
    @Transactional(readOnly = true)
    public PageResponse<LeaveBalanceRow> list(int year, @Nullable UUID teamId, @Nullable String search,
                                              @Nullable Boolean active, Pageable pageable) {
        LeaveService.requireYear(year, "year");
        Optional<Scope> scope = accessScope.scopeOf(ScopedPermission.LEAVE_READ);
        if (scope.isEmpty() || scope.get() == Scope.SELF) {
            throw ApiException.forbidden();
        }
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.LEAVE_READ);
        Set<UUID> only = teamId == null ? null : teams.membersOf(List.of(teamId));
        Page<EmployeeInfo> page = employees.search(new EmployeeQuery(filter, only, active, search,
                LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31)), pageable);
        List<UUID> ids = page.getContent().stream().map(EmployeeInfo::id).toList();
        Map<UUID, IdName> teamsOf = teams.teamsOf(ids);
        return LeaveService.page(page, balances.rows(page.getContent(), year, teamsOf, clock));
    }

    /** Adds or removes days; audited with the reason. */
    @Transactional
    public LeaveBalanceResponse adjust(UUID employeeId, int year, LeaveBalanceAdjustmentRequest request) {
        LeaveService.requireYear(year, "year");
        accessScope.require(ScopedPermission.LEAVE_BALANCES_MANAGE, employeeId);
        int days = Objects.requireNonNull(request.days());
        if (days == 0) {
            throw ApiException.invalidField("days", FieldErrorCode.INVALID);
        }
        locks.lockEmployee(employeeId);
        EmployeeInfo employee = employees.get(employeeId);
        long version = balanceRows.findByEmployeeIdAndYear(employeeId, year).map(LeaveBalance::getVersion).orElse(0L);
        if (request.version() != null && request.version() != version) {
            throw ApiException.conflict("The resource was changed by someone else. Reload it.");
        }
        String reason = request.reason().strip();
        LeaveBalanceAdjustment saved = adjustments.save(new LeaveBalanceAdjustment(employeeId, year, days, reason,
                clock.instant(), accessScope.currentUserId()));
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("year", year);
        details.put("days", days);
        details.put("reason", reason);
        audit.record("LEAVE_BALANCE_ADJUSTED", "LEAVE_BALANCE_ADJUSTMENT", saved.getId(), employeeId, details);
        return balances.response(employeeId, year, employee.today(clock));
    }

    /** The adjustments of one year, newest first. */
    @Transactional(readOnly = true)
    public List<LeaveBalanceAdjustmentResponse> adjustments(UUID employeeId, int year) {
        LeaveService.requireYear(year, "year");
        accessScope.require(ScopedPermission.LEAVE_READ, employeeId);
        employees.get(employeeId);
        List<LeaveBalanceAdjustment> found = adjustments.findAllByEmployeeIdAndYearOrderByCreatedAtDesc(employeeId,
                year);
        Map<UUID, String> names = employees.displayNamesByUserIds(found.stream()
                .map(LeaveBalanceAdjustment::getCreatedByUserId).filter(Objects::nonNull).distinct().toList());
        return found.stream().map(adjustment -> new LeaveBalanceAdjustmentResponse(adjustment.getId(),
                adjustment.getEmployeeId(), adjustment.getYear(), adjustment.getDays(), adjustment.getReason(),
                adjustment.getCreatedAt(), adjustment.getCreatedByUserId(),
                adjustment.getCreatedByUserId() == null ? null : names.get(adjustment.getCreatedByUserId())))
                .toList();
    }
}
