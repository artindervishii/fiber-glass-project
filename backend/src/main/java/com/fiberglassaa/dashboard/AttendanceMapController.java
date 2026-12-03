package com.fiberglassaa.dashboard;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.dashboard.api.AttendanceMapResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/attendance/map")
@Tag(name = "Dashboard")
public class AttendanceMapController {

    private final AttendanceMapService map;

    AttendanceMapController(AttendanceMapService map) {
        this.map = map;
    }

    @GetMapping
    @Operation(summary = "Start and stop locations of a day, for the map",
            description = "Needs attendance.read team/all; sessions of employees in scope whose work day is the date "
                    + "(each employee's own time zone). Coordinates are never logged; each call is audited without them.")
    public AttendanceMapResponse getAttendanceMap(
            @Parameter(description = "Default: today in the company time zone.")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate date,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable UUID jobSiteId) {
        return map.map(date, teamId, jobSiteId);
    }
}
