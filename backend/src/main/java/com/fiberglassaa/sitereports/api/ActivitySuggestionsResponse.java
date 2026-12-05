package com.fiberglassaa.sitereports.api;

import java.util.List;

/** Activities used on the job site's project, most used first (at most 20). */
public record ActivitySuggestionsResponse(List<String> items) {
}
