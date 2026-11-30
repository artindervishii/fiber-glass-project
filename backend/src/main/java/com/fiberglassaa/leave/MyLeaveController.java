package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.leave.api.AttachDocumentRequest;
import com.fiberglassaa.leave.api.CreateLeaveRequest;
import com.fiberglassaa.leave.api.LeaveBalanceResponse;
import com.fiberglassaa.leave.api.LeavePreviewRequest;
import com.fiberglassaa.leave.api.LeavePreviewResponse;
import com.fiberglassaa.leave.api.LeaveRequestResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me")
@Tag(name = "Leave", description = "Own leave balance and requests.")
public class MyLeaveController {

    private final LeaveService leave;

    public MyLeaveController(LeaveService leave) {
        this.leave = leave;
    }

    @GetMapping("/leave/balance")
    @Operation(summary = "My leave balance")
    public LeaveBalanceResponse getMyLeaveBalance(
            @Parameter(description = "Defaults to the current year.", example = "2026") @RequestParam(required = false) @Nullable Integer year) {
        return leave.balance(year);
    }

    @PostMapping("/leave-requests/preview")
    @Operation(summary = "Preview a leave request", description = "Working days, excluded dates, balance after, shortfall and overlaps. Errors: LEAVE_INVALID_RANGE.")
    public LeavePreviewResponse previewMyLeaveRequest(@Valid @RequestBody LeavePreviewRequest request) {
        return leave.preview(request);
    }

    @GetMapping("/leave-requests")
    @Operation(summary = "List my leave requests", description = "Newest first.")
    public PageResponse<LeaveRequestResponse> listMyLeaveRequests(
            @RequestParam(required = false) @Nullable LeaveRequestStatus status,
            @RequestParam(required = false) @Nullable Integer year,
            @ParameterObject Pageable pageable) {
        return leave.list(status, year, pageable);
    }

    @PostMapping("/leave-requests")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Submit a leave request",
            description = "Errors: LEAVE_INVALID_RANGE, LEAVE_OVERLAP, LEAVE_INSUFFICIENT_BALANCE.")
    public LeaveRequestResponse createMyLeaveRequest(@Valid @RequestBody CreateLeaveRequest request) {
        return leave.create(request);
    }

    @GetMapping("/leave-requests/{leaveRequestId}")
    @Operation(summary = "Get one of my leave requests")
    public LeaveRequestResponse getMyLeaveRequest(@PathVariable UUID leaveRequestId) {
        return leave.get(leaveRequestId);
    }

    @PostMapping("/leave-requests/{leaveRequestId}/cancel")
    @Operation(summary = "Cancel a leave request", description = "LEAVE_NOT_CANCELLABLE when no longer allowed.")
    public LeaveRequestResponse cancelMyLeaveRequest(@PathVariable UUID leaveRequestId) {
        return leave.cancel(leaveRequestId);
    }

    @PostMapping("/leave-requests/{leaveRequestId}/documents")
    @Operation(summary = "Attach an uploaded document (e.g. the sick certificate added later)")
    public LeaveRequestResponse attachMyLeaveDocument(@PathVariable UUID leaveRequestId,
                                                      @Valid @RequestBody AttachDocumentRequest request) {
        return leave.attachDocument(leaveRequestId, request);
    }
}
