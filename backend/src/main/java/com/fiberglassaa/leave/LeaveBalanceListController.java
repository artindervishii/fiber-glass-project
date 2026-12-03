package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.leave.api.LeaveBalanceAdjustmentRequest;
import com.fiberglassaa.leave.api.LeaveBalanceAdjustmentResponse;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeaveBalanceRow;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Leave management", description = "Leave review and balances (leave.read.*, leave.approve.*, leave.balances.manage.all).")
public class LeaveBalanceListController {

    private final LeaveBalanceAdminService balances;

    public LeaveBalanceListController(LeaveBalanceAdminService balances) {
        this.balances = balances;
    }

    @GetMapping("/leave-balances")
    @Operation(summary = "List leave balances of many employees",
            description = "Needs leave.read team/all; employees in scope who are employed in the year. Sort: lastName, "
                    + "firstName, employeeNumber.")
    public PageResponse<LeaveBalanceRow> listLeaveBalances(
            @Parameter(example = "2026") @RequestParam int year,
            @RequestParam(required = false) @Nullable UUID teamId,
            @Parameter(description = "Matches name, employee number or email.")
            @RequestParam(required = false) @Nullable String search,
            @RequestParam(required = false) @Nullable Boolean active,
            @ParameterObject Pageable pageable) {
        return balances.list(year, teamId, search, active, pageable);
    }

    @PostMapping("/employees/{employeeId}/leave-balances/{year}/adjustments")
    @Operation(summary = "Adjust an employee's leave balance by some days",
            description = "Needs leave.balances.manage. Audited with the reason. Returns the new balance; a negative "
                    + "adjustment may leave remainingDays below 0.")
    public LeaveBalanceResponse adjustEmployeeLeaveBalance(@PathVariable UUID employeeId, @PathVariable int year,
                                                           @Valid @RequestBody LeaveBalanceAdjustmentRequest request) {
        return balances.adjust(employeeId, year, request);
    }

    @GetMapping("/employees/{employeeId}/leave-balances/{year}/adjustments")
    @Operation(summary = "List the adjustments of a year's balance", description = "Newest first. Needs leave.read.")
    public List<LeaveBalanceAdjustmentResponse> listEmployeeLeaveBalanceAdjustments(@PathVariable UUID employeeId,
                                                                                   @PathVariable int year) {
        return balances.adjustments(employeeId, year);
    }
}
