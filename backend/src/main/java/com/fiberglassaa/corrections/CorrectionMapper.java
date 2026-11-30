package com.fiberglassaa.corrections;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.corrections.api.TimeCorrectionResponse;
import org.jspecify.annotations.Nullable;

/** Entity → DTO mapping for time corrections. */
final class CorrectionMapper {

    private CorrectionMapper() {
    }

    static TimeCorrectionResponse toResponse(TimeCorrection correction, EmployeeRef employee,
                                             @Nullable String reviewerName) {
        boolean decided = correction.getDecidedAt() != null;
        return new TimeCorrectionResponse(correction.getId(), employee, correction.getWorkDate(),
                correction.getSessionId(), correction.getType(), correction.original(), correction.requested(),
                correction.getRequestedWorkedMinutes(), correction.proposal(), correction.getReasonCode(),
                correction.getNote(), correction.getStatus(), correction.getSubmittedAt(), reviewerName,
                correction.getDecidedAt(), decided ? reviewerName : null, correction.getResponse(),
                correction.getVersion());
    }
}
