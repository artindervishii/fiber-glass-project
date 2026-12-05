package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A safety briefing as written. Saved as a draft; publishing sends it.")
public record BriefingRequest(
        @Schema(example = "Annual safety instruction 2026") @NotBlank @Size(max = 160) String title,
        @Schema(description = "Plain text: paragraphs separated by a blank line, list lines starting with \"- \". No "
                + "HTML; clients show it as text.")
        @NotBlank @Size(max = 20000) String content,
        @NotNull @Valid BriefingContactRequest contactPerson,
        @NotNull @Valid BriefingAudienceRequest audience,
        @Schema(description = "Recipients confirm by this day (company time zone).") @NotNull LocalDate dueOn,
        @Schema(description = "Repeat automatically: a new round is published this many months after publishing.",
                example = "12")
        @Nullable @Min(1) @Max(36) Integer repeatEveryMonths,
        @Nullable @Size(max = 5) List<@NotNull @Valid BriefingQuestionRequest> questions,
        @Schema(description = "A PDF uploaded with POST /briefings/attachments.") @Nullable UUID attachmentDocumentId,
        @Schema(description = "Required when updating: the version this edit is based on.") @Nullable Long version) {
}
