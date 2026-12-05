package com.fiberglassaa.qualifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "One employee's qualifications: expired first, then expiring soon, then valid; each by expiry "
        + "date (no expiry last), then type name.")
public record QualificationListResponse(List<QualificationResponse> items) {
}
