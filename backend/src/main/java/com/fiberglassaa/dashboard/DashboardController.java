package com.fiberglassaa.dashboard;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.dashboard.api.DashboardOverviewResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/dashboard")
@Tag(name = "Dashboard", description = "Aggregated figures for the admin dashboard, within the caller's scope.")
public class DashboardController {

    private final DashboardService dashboard;

    DashboardController(DashboardService dashboard) {
        this.dashboard = dashboard;
    }

    @GetMapping("/overview")
    @Operation(summary = "Counts for the dashboard start page",
            description = "Each part needs its own permission with TEAM or ALL scope and is absent otherwise; FORBIDDEN "
                    + "when the caller has none of them. Only active employees count.")
    public DashboardOverviewResponse getDashboardOverview(
            @Parameter(description = "Count only this team's members (never widens the caller's scope).")
            @RequestParam(required = false) @Nullable UUID teamId) {
        return dashboard.overview(teamId);
    }
}
