package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "A filter the report accepts; name is the field of ReportParameters.")
public record ReportParameterDefinition(
        @Schema(example = "from") String name,
        ReportParameterType type,
        boolean required,
        @Schema(description = "ENUM only.", example = "[\"PENDING\", \"APPROVED\"]") @Nullable List<String> allowedValues,
        @Schema(description = "What an absent value means, where it is not \"no filter\".", example = "APPROVED_ONLY")
        @Nullable String defaultValue) {
}
