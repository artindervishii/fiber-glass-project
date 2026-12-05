package com.fiberglassaa.qualifications.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record QualificationMatrixRow(
        EmployeeRef employee,
        @Nullable IdName team,
        @Schema(description = "One cell per listed type the employee has a record of; a missing cell means none.")
        List<QualificationMatrixCell> cells) {
}
