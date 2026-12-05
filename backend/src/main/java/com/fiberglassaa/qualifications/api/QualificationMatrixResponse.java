package com.fiberglassaa.qualifications.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Active employees in the caller's scope (a page, by name) against qualification types.")
public record QualificationMatrixResponse(
        @Schema(description = "Active types with at least one record in scope, or every active type with allTypes=true; "
                + "by name.")
        List<IdName> types,
        List<QualificationMatrixRow> items,
        @Schema(description = "Zero-based page index.", example = "0") int page,
        @Schema(example = "20") int size,
        @Schema(example = "57") long totalItems,
        @Schema(example = "3") int totalPages) {
}
