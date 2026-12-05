package com.fiberglassaa.briefings.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A briefing with its content: the summary fields plus content, contact, audience, questions and "
        + "attachment.")
public record BriefingDetailResponse(
        UUID id,
        String title,
        BriefingStatus status,
        LocalDate dueOn,
        @Nullable Instant publishedAt,
        @Nullable Integer repeatEveryMonths,
        BriefingAudienceType audienceType,
        int recipients,
        int confirmed,
        int overdue,
        @Nullable UUID previousBriefingId,
        @Nullable LocalDate nextRoundOn,
        @Nullable EmployeeRef createdBy,
        Instant updatedAt,
        long version,
        String content,
        BriefingContactResponse contactPerson,
        BriefingAudienceResponse audience,
        List<BriefingQuestion> questions,
        @Nullable BriefingAttachmentResponse attachment) {
}
