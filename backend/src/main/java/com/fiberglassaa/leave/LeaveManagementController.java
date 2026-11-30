package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeaveDecisionRequest;
import com.fiberglassaa.leave.api.LeaveRequestResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.leave.api.UpdateLeaveBalanceRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Leave management", description = "Leave review and balances (leave.read.*, leave.approve.*, leave.balances.manage.all).")
public class LeaveManagementController {

    private final LeaveManagementService leave;

    public LeaveManagementController(LeaveManagementService leave) {
        this.leave = leave;
    }

    @GetMapping("/leave-requests")
    @Operation(summary = "List leave requests", description = "Scoped to supervised teams unless leave.read.all.")
    public PageResponse<LeaveRequestResponse> listLeaveRequests(
            @RequestParam(required = false) @Nullable LeaveRequestStatus status,
            @RequestParam(required = false) @Nullable LeaveType type,
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable UUID teamId,
            @Parameter(description = "Requests ending on or after this date.") @RequestParam(required = false) @Nullable LocalDate from,
            @Parameter(description = "Requests starting on or before this date.") @RequestParam(required = false) @Nullable LocalDate to,
            @ParameterObject Pageable pageable) {
        return leave.list(status, type, employeeId, teamId, from, to, pageable);
    }

    @GetMapping("/leave-requests/{leaveRequestId}")
    @Operation(summary = "Get a leave request")
    public LeaveRequestResponse getLeaveRequest(@PathVariable UUID leaveRequestId) {
        return leave.get(leaveRequestId);
    }

    @PostMapping("/leave-requests/{leaveRequestId}/approve")
    @Operation(summary = "Approve a leave request", description = "Updates the balance and notifies the employee.")
    public LeaveRequestResponse approveLeaveRequest(@PathVariable UUID leaveRequestId,
                                                    @Valid @RequestBody LeaveDecisionRequest request) {
        return leave.approve(leaveRequestId, request);
    }

    @PostMapping("/leave-requests/{leaveRequestId}/reject")
    @Operation(summary = "Reject a leave request")
    public LeaveRequestResponse rejectLeaveRequest(@PathVariable UUID leaveRequestId,
                                                   @Valid @RequestBody LeaveDecisionRequest request) {
        return leave.reject(leaveRequestId, request);
    }

    @GetMapping("/employees/{employeeId}/leave-balances/{year}")
    @Operation(summary = "Get an employee's leave balance")
    public LeaveBalanceResponse getEmployeeLeaveBalance(@PathVariable UUID employeeId, @PathVariable int year) {
        return leave.balance(employeeId, year);
    }

    @PutMapping("/employees/{employeeId}/leave-balances/{year}")
    @Operation(summary = "Set an employee's entitlement and carry-over for a year")
    public LeaveBalanceResponse updateEmployeeLeaveBalance(@PathVariable UUID employeeId, @PathVariable int year,
                                                           @Valid @RequestBody UpdateLeaveBalanceRequest request) {
        return leave.updateBalance(employeeId, year, request);
    }
}
