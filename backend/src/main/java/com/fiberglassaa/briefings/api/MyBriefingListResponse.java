package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Pending briefings first by due date, then confirmed ones, newest confirmation first.")
public record MyBriefingListResponse(List<MyBriefingResponse> items) {
}
