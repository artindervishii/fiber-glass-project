package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A briefing to read and confirm: MyBriefingResponse plus content, contact, questions (without "
        + "answers) and attachment.")
public record MyBriefingDetailResponse(
        UUID id,
        String title,
        LocalDate dueOn,
        BriefingRecipientStatus status,
        boolean overdue,
        @Nullable Instant confirmedAt,
        Instant publishedAt,
        boolean hasQuestions,
        boolean hasAttachment,
        String content,
        MyBriefingContact contactPerson,
        List<MyBriefingQuestion> questions,
        @Nullable MyBriefingAttachment attachment) {
}
