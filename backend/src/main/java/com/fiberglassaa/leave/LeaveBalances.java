package com.fiberglassaa.leave;

import com.fiberglassaa.leave.LeaveDayCalculator.Balance;
import com.fiberglassaa.leave.LeaveDayCalculator.YearAccount;
import com.fiberglassaa.leave.LeaveDayCalculator.YearAllowance;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.LeavePolicy;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Loads allowances and booked days and turns them into balances with {@link LeaveDayCalculator}. */
@Component
class LeaveBalances {

    private static final List<LeaveRequestStatus> BOOKED = List.of(LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED);

    private final LeaveBalanceRepository balances;
    private final LeaveRequestRepository requests;
    private final CompanySettingsService companySettings;

    LeaveBalances(LeaveBalanceRepository balances, LeaveRequestRepository requests,
                  CompanySettingsService companySettings) {
        this.balances = balances;
        this.requests = requests;
        this.companySettings = companySettings;
    }

    /** The balance of one year for the response; a year without a stored row uses the policy default. */
    LeaveBalanceResponse response(UUID employeeId, int year, LocalDate today) {
        LeavePolicy policy = companySettings.leavePolicy();
        Optional<LeaveBalance> stored = balances.findByEmployeeIdAndYear(employeeId, year);
        YearAllowance allowance = allowance(year, stored, policy);
        List<LeaveDay> booked = requests.findPaidDays(employeeId, LeaveType.ANNUAL, BOOKED,
                LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
        Balance balance = LeaveDayCalculator.balance(allowance, today, booked);
        return new LeaveBalanceResponse(employeeId, year, allowance.entitlementDays(), allowance.carriedOverDays(),
                allowance.carriedOverDays() > 0 ? allowance.carryOverExpiresOn() : null, 0, balance.totalDays(),
                balance.usedDays(), balance.approvedUpcomingDays(), balance.pendingDays(), balance.remainingDays(),
                stored.map(LeaveBalance::getVersion).orElse(0L));
    }

    /** Accounts of every year from {@code fromYear} to {@code toYear} with the annual days already booked. */
    Map<Integer, YearAccount> accounts(UUID employeeId, int fromYear, int toYear) {
        LeavePolicy policy = companySettings.leavePolicy();
        Map<Integer, LeaveBalance> stored = new HashMap<>();
        balances.findAllByEmployeeIdAndYearBetween(employeeId, fromYear, toYear)
                .forEach(balance -> stored.put(balance.getYear(), balance));
        List<LeaveDay> booked = requests.findPaidDays(employeeId, LeaveType.ANNUAL, BOOKED,
                LocalDate.of(fromYear, 1, 1), LocalDate.of(toYear, 12, 31));
        Map<Integer, YearAccount> result = new HashMap<>();
        for (int year = fromYear; year <= toYear; year++) {
            int y = year;
            YearAllowance allowance = allowance(year, Optional.ofNullable(stored.get(year)), policy);
            result.put(year, YearAccount.of(allowance,
                    booked.stream().map(LeaveDay::date).filter(date -> date.getYear() == y).toList()));
        }
        return result;
    }

    private static YearAllowance allowance(int year, Optional<LeaveBalance> stored, LeavePolicy policy) {
        LocalDate expiry = LeaveDayCalculator.carryOverExpiry(year, policy.carryOverExpiryMonth(),
                policy.carryOverExpiryDay());
        return stored.map(balance -> new YearAllowance(year, balance.getEntitlementDays(),
                        balance.getCarriedOverDays(), expiry))
                .orElseGet(() -> new YearAllowance(year, policy.annualLeaveDays(), 0, expiry));
    }
}
