package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record TeamMemberStatusResponse(
        EmployeeRef employee,
        @Nullable IdName team,
        AttendanceState state,
        @Nullable Instant sessionStartedAt,
        @Nullable Instant currentBreakStartedAt,
        @Nullable JobSiteRef jobSite,
        int todayWorkedMinutes,
        int todayBreakMinutes,
        List<AttendanceFlag> flags,
        List<OpenIssue> openIssues) {
}
