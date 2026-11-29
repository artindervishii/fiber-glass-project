package com.fiberglassaa.timesheet.api;

import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.attendance.api.LocationResponse;
import com.fiberglassaa.common.api.JobSiteRef;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record WorkSessionResponse(
        UUID id,
        Instant startedAt,
        @Nullable Instant endedAt,
        @Nullable JobSiteRef jobSite,
        @Nullable LocationResponse startLocation,
        @Nullable LocationResponse stopLocation,
        List<BreakPeriod> breaks,
        int workedMinutes,
        int breakMinutes,
        List<SessionFlag> flags) {
}
