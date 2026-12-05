package com.fiberglassaa.sitereports.api;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** A job site with every day of the range. */
public record SiteReportCoverageSite(
        JobSiteRef jobSite,
        @Nullable IdName project,
        List<SiteReportCoverageDay> days) {
}
