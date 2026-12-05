package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingAttachmentResponse;
import com.fiberglassaa.briefings.api.BriefingAudienceResponse;
import com.fiberglassaa.briefings.api.BriefingAudienceType;
import com.fiberglassaa.briefings.api.BriefingContactResponse;
import com.fiberglassaa.briefings.api.BriefingDetailResponse;
import com.fiberglassaa.briefings.api.BriefingQuestion;
import com.fiberglassaa.briefings.api.BriefingRecipientStatus;
import com.fiberglassaa.briefings.api.BriefingStatus;
import com.fiberglassaa.briefings.api.BriefingSummaryResponse;
import com.fiberglassaa.briefings.api.MyBriefingAttachment;
import com.fiberglassaa.briefings.api.MyBriefingContact;
import com.fiberglassaa.briefings.api.MyBriefingDetailResponse;
import com.fiberglassaa.briefings.api.MyBriefingResponse;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Objects;
import org.jspecify.annotations.Nullable;

/** Briefings to responses. Counts and names are looked up by the services and passed in. */
final class BriefingMapper {

    private BriefingMapper() {
    }

    /** Recipients, confirmations and overdue recipients of one briefing in the caller's scope. */
    record Counts(int recipients, int confirmed, int overdue) {

        static final Counts NONE = new Counts(0, 0, 0);
    }

    static BriefingSummaryResponse summary(Briefing briefing, Counts counts, @Nullable EmployeeRef createdBy,
                                           @Nullable LocalDate nextRoundOn) {
        return new BriefingSummaryResponse(briefing.getId(), briefing.getTitle(), briefing.getStatus(),
                briefing.getDueOn(), briefing.getPublishedAt(), briefing.getRepeatEveryMonths(),
                briefing.getAudienceType(), counts.recipients(), counts.confirmed(), counts.overdue(),
                briefing.getPreviousBriefingId(), nextRoundOn, createdBy, briefing.getUpdatedAt(),
                briefing.getVersion());
    }

    static BriefingDetailResponse detail(BriefingSummaryResponse summary, Briefing briefing,
                                         BriefingContactResponse contact, List<IdName> teams,
                                         List<EmployeeRef> employees, List<BriefingQuestion> questions,
                                         @Nullable BriefingAttachment attachment) {
        BriefingAudienceType type = briefing.getAudienceType();
        BriefingAudienceResponse audience = new BriefingAudienceResponse(type,
                type == BriefingAudienceType.TEAMS ? teams : null,
                type == BriefingAudienceType.EMPLOYEES ? employees : null);
        BriefingAttachmentResponse file = attachment == null ? null
                : new BriefingAttachmentResponse(attachment.getId(), attachment.getFileName(), attachment.getSizeBytes());
        return new BriefingDetailResponse(summary.id(), summary.title(), summary.status(), summary.dueOn(),
                summary.publishedAt(), summary.repeatEveryMonths(), summary.audienceType(), summary.recipients(),
                summary.confirmed(), summary.overdue(), summary.previousBriefingId(), summary.nextRoundOn(),
                summary.createdBy(), summary.updatedAt(), summary.version(), briefing.getContent(), contact, audience,
                questions, file);
    }

    static MyBriefingResponse mine(Briefing briefing, BriefingRecipient recipient, LocalDate today,
                                   boolean hasQuestions) {
        return new MyBriefingResponse(briefing.getId(), briefing.getTitle(), briefing.getDueOn(),
                status(recipient), overdue(briefing, recipient, today), recipient.getConfirmedAt(),
                Objects.requireNonNull(briefing.getPublishedAt(), "Recipients exist only once it is published"),
                hasQuestions, briefing.getAttachmentId() != null);
    }

    static MyBriefingDetailResponse myDetail(MyBriefingResponse summary, Briefing briefing, MyBriefingContact contact,
                                             List<BriefingQuestions.Stored> questions,
                                             @Nullable BriefingAttachment attachment) {
        return new MyBriefingDetailResponse(summary.id(), summary.title(), summary.dueOn(), summary.status(),
                summary.overdue(), summary.confirmedAt(), summary.publishedAt(), summary.hasQuestions(),
                summary.hasAttachment(), briefing.getContent(), contact,
                questions.stream().map(BriefingQuestions::toRecipientView).toList(),
                attachment == null ? null : new MyBriefingAttachment(attachment.getFileName(), attachment.getSizeBytes()));
    }

    static BriefingRecipientStatus status(BriefingRecipient recipient) {
        return recipient.isConfirmed() ? BriefingRecipientStatus.CONFIRMED : BriefingRecipientStatus.PENDING;
    }

    /** Only published briefings make anyone overdue; an archived one is closed. */
    static boolean overdue(Briefing briefing, BriefingRecipient recipient, LocalDate today) {
        return briefing.getStatus() == BriefingStatus.PUBLISHED
                && BriefingSchedule.overdue(recipient.isConfirmed(), briefing.getDueOn(), today);
    }

    /** The day the briefing was published, in the company time zone. */
    static @Nullable LocalDate publishedOn(Briefing briefing, ZoneId zone) {
        return briefing.getPublishedAt() == null ? null : LocalDate.ofInstant(briefing.getPublishedAt(), zone);
    }
}
