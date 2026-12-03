package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.LeaveDayCalculator.Balance;
import com.fiberglassaa.leave.LeaveDayCalculator.YearAccount;
import com.fiberglassaa.leave.LeaveDayCalculator.YearAllowance;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeaveBalanceRow;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.LeavePolicy;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Loads allowances, HR adjustments and booked days and turns them into balances with {@link LeaveDayCalculator}.
 * Adjustments count like entitlement days, so planning, validation and the balance shown always agree.
 */
@Component
class LeaveBalances {

    private static final List<LeaveRequestStatus> BOOKED = List.of(LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED);

    private final LeaveBalanceRepository balances;
    private final LeaveBalanceAdjustmentRepository adjustments;
    private final LeaveRequestRepository requests;
    private final CompanySettingsService companySettings;

    LeaveBalances(LeaveBalanceRepository balances, LeaveBalanceAdjustmentRepository adjustments,
                  LeaveRequestRepository requests, CompanySettingsService companySettings) {
        this.balances = balances;
        this.adjustments = adjustments;
        this.requests = requests;
        this.companySettings = companySettings;
    }

    /** The balance of one year for the response; a year without a stored row uses the policy default. */
    LeaveBalanceResponse response(UUID employeeId, int year, LocalDate today) {
        LeavePolicy policy = companySettings.leavePolicy();
        Optional<LeaveBalance> stored = balances.findByEmployeeIdAndYear(employeeId, year);
        int adjustment = adjustmentSums(List.of(employeeId), year, year).getOrDefault(key(employeeId, year), 0);
        YearAllowance base = allowance(year, stored, policy, 0);
        List<LeaveDay> booked = requests.findPaidDays(employeeId, LeaveType.ANNUAL, BOOKED,
                LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
        Balance balance = LeaveDayCalculator.balance(allowance(year, stored, policy, adjustment), today, booked);
        return new LeaveBalanceResponse(employeeId, year, base.entitlementDays(), base.carriedOverDays(),
                base.carriedOverDays() > 0 ? base.carryOverExpiresOn() : null, adjustment, balance.totalDays(),
                balance.usedDays(), balance.approvedUpcomingDays(), balance.pendingDays(), balance.remainingDays(),
                stored.map(LeaveBalance::getVersion).orElse(0L));
    }

    /** The same figures as {@link #response} for a page of employees, in a fixed number of queries. */
    List<LeaveBalanceRow> rows(List<EmployeeInfo> employees, int year, Map<UUID, IdName> teams, Clock clock) {
        if (employees.isEmpty()) {
            return List.of();
        }
        LeavePolicy policy = companySettings.leavePolicy();
        List<UUID> ids = employees.stream().map(EmployeeInfo::id).toList();
        Map<UUID, LeaveBalance> stored = new HashMap<>();
        balances.findAllByEmployeeIdInAndYear(ids, year).forEach(row -> stored.put(row.getEmployeeId(), row));
        Map<String, Integer> sums = adjustmentSums(ids, year, year);
        Map<UUID, List<LeaveDay>> booked = new HashMap<>();
        requests.findPaidDaysOfEmployees(ids, LeaveType.ANNUAL, BOOKED, LocalDate.of(year, 1, 1),
                        LocalDate.of(year, 12, 31))
                .forEach(day -> booked.computeIfAbsent(day.employeeId(), id -> new ArrayList<>())
                        .add(new LeaveDay(day.date(), day.type(), day.status(), day.paid())));
        List<LeaveBalanceRow> rows = new ArrayList<>(employees.size());
        for (EmployeeInfo employee : employees) {
            Optional<LeaveBalance> row = Optional.ofNullable(stored.get(employee.id()));
            int adjustment = sums.getOrDefault(key(employee.id(), year), 0);
            YearAllowance base = allowance(year, row, policy, 0);
            Balance balance = LeaveDayCalculator.balance(allowance(year, row, policy, adjustment),
                    employee.today(clock), booked.getOrDefault(employee.id(), List.of()));
            rows.add(new LeaveBalanceRow(employee.toRef(), teams.get(employee.id()), year, base.entitlementDays(),
                    base.carriedOverDays(), base.carriedOverDays() > 0 ? base.carryOverExpiresOn() : null, adjustment,
                    balance.totalDays(), balance.usedDays(), balance.approvedUpcomingDays(), balance.pendingDays(),
                    balance.remainingDays(), row.map(LeaveBalance::getVersion).orElse(0L)));
        }
        return rows;
    }

    /** Accounts of every year from {@code fromYear} to {@code toYear} with the annual days already booked. */
    Map<Integer, YearAccount> accounts(UUID employeeId, int fromYear, int toYear) {
        LeavePolicy policy = companySettings.leavePolicy();
        Map<Integer, LeaveBalance> stored = new HashMap<>();
        balances.findAllByEmployeeIdAndYearBetween(employeeId, fromYear, toYear)
                .forEach(balance -> stored.put(balance.getYear(), balance));
        Map<String, Integer> sums = adjustmentSums(List.of(employeeId), fromYear, toYear);
        List<LeaveDay> booked = requests.findPaidDays(employeeId, LeaveType.ANNUAL, BOOKED,
                LocalDate.of(fromYear, 1, 1), LocalDate.of(toYear, 12, 31));
        Map<Integer, YearAccount> result = new HashMap<>();
        for (int year = fromYear; year <= toYear; year++) {
            int y = year;
            YearAllowance allowance = allowance(year, Optional.ofNullable(stored.get(year)), policy,
                    sums.getOrDefault(key(employeeId, year), 0));
            result.put(year, YearAccount.of(allowance,
                    booked.stream().map(LeaveDay::date).filter(date -> date.getYear() == y).toList()));
        }
        return result;
    }

    private Map<String, Integer> adjustmentSums(List<UUID> employeeIds, int fromYear, int toYear) {
        Map<String, Integer> sums = new HashMap<>();
        for (LeaveAdjustmentSum sum : adjustments.sumByYear(employeeIds, fromYear, toYear)) {
            sums.put(key(sum.employeeId(), sum.year()), Math.toIntExact(sum.days()));
        }
        return sums;
    }

    private static String key(UUID employeeId, int year) {
        return employeeId + "/" + year;
    }

    /** The year's allowance; {@code adjustmentDays} count like entitlement days. */
    private static YearAllowance allowance(int year, Optional<LeaveBalance> stored, LeavePolicy policy,
                                           int adjustmentDays) {
        LocalDate expiry = LeaveDayCalculator.carryOverExpiry(year, policy.carryOverExpiryMonth(),
                policy.carryOverExpiryDay());
        return stored.map(balance -> new YearAllowance(year, balance.getEntitlementDays() + adjustmentDays,
                        balance.getCarriedOverDays(), expiry))
                .orElseGet(() -> new YearAllowance(year, policy.annualLeaveDays() + adjustmentDays, 0, expiry));
    }
}
