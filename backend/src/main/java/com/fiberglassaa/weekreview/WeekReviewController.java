package com.fiberglassaa.weekreview;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.weekreview.api.ApproveWeekRequest;
import com.fiberglassaa.weekreview.api.RequestWeekClarificationRequest;
import com.fiberglassaa.weekreview.api.WeekReviewOverview;
import com.fiberglassaa.weekreview.api.WeekReviewResponse;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Weekly review", description = "Supervisors approve an employee's week of hours or ask about it. Reading "
        + "needs timesheets.read, deciding timesheets.approve (team/all; never one's own week). Nothing is locked: "
        + "a later approved correction or late attendance event reopens an approved week.")
public class WeekReviewController {

    private final WeekReviewService reviews;

    WeekReviewController(WeekReviewService reviews) {
        this.reviews = reviews;
    }

    @GetMapping("/week-reviews")
    @Operation(summary = "Week reviews of many employees",
            description = "One row per employee in scope employed that week, NOT_REVIEWED included. Sort: lastName, "
                    + "firstName, employeeNumber.")
    public PageResponse<WeekReviewResponse> listWeekReviews(
            @Parameter(description = "A Monday.", example = "2026-11-23")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable WeekReviewStatus status,
            @RequestParam(required = false) @Nullable String search,
            @ParameterObject Pageable pageable) {
        return reviews.list(weekStart, teamId, status, search, pageable);
    }

    @GetMapping("/week-reviews/overview")
    @Operation(summary = "Tab counts and totals of a week",
            description = "Counts per status and the week's totals for everyone GET /week-reviews lists with the "
                    + "same weekStart, teamId and search. VALIDATION_FAILED unless weekStart is a Monday.")
    public WeekReviewOverview getWeekReviewOverview(
            @Parameter(description = "A Monday.", example = "2026-11-23")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable String search) {
        return reviews.overview(weekStart, teamId, search);
    }

    @GetMapping("/employees/{employeeId}/week-reviews/{weekStart}")
    @Operation(summary = "The review of one employee's week", description = "VALIDATION_FAILED unless weekStart is a Monday.")
    public WeekReviewResponse getWeekReview(@PathVariable UUID employeeId,
                                            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart) {
        return reviews.get(employeeId, weekStart);
    }

    @PostMapping("/employees/{employeeId}/week-reviews/{weekStart}/approve")
    @Operation(summary = "Approve an employee's week", description = "Weeks that have not started yet cannot be approved "
            + "(VALIDATION_FAILED). CONFLICT when the week is already approved, the version is stale or a time "
            + "correction for one of its days is pending. Audited.")
    public WeekReviewResponse approveWeek(@PathVariable UUID employeeId,
                                          @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
                                          @Valid @RequestBody ApproveWeekRequest request) {
        return reviews.approve(employeeId, weekStart, request);
    }

    @PostMapping("/employees/{employeeId}/week-reviews/{weekStart}/request-clarification")
    @Operation(summary = "Ask the employee about their week",
            description = "Notifies the employee in the app with the message (the push stays generic). CONFLICT "
                    + "when the version is stale. Audited.")
    public WeekReviewResponse requestWeekClarification(@PathVariable UUID employeeId,
                                                       @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
                                                       @Valid @RequestBody RequestWeekClarificationRequest request) {
        return reviews.requestClarification(employeeId, weekStart, request);
    }
}
