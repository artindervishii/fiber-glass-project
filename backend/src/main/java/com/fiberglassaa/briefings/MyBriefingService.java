package com.fiberglassaa.briefings;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.briefings.BriefingFiles.AttachmentFile;
import com.fiberglassaa.briefings.api.BriefingConfirmRequest;
import com.fiberglassaa.briefings.api.BriefingRecipientStatus;
import com.fiberglassaa.briefings.api.BriefingStatus;
import com.fiberglassaa.briefings.api.MyBriefingContact;
import com.fiberglassaa.briefings.api.MyBriefingDetailResponse;
import com.fiberglassaa.briefings.api.MyBriefingListResponse;
import com.fiberglassaa.briefings.api.MyBriefingResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.events.BriefingSettled;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Safety briefings in the app. Recipients always see and confirm their own briefings, without any permission; for
 * everyone else a briefing doesn't exist (NOT_FOUND). Responses never contain the correct answers.
 */
@Service
public class MyBriefingService {

    private final BriefingRepository briefings;
    private final BriefingRecipientRepository recipients;
    private final BriefingQuestions questions;
    private final BriefingFiles files;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final TransactionTemplate transactions;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    MyBriefingService(BriefingRepository briefings, BriefingRecipientRepository recipients,
                      BriefingQuestions questions, BriefingFiles files, EmployeeDirectory employees,
                      CompanySettingsService settings, AccessScope accessScope, AuditService audit,
                      TransactionTemplate transactions, ApplicationEventPublisher events, Clock clock) {
        this.briefings = briefings;
        this.recipients = recipients;
        this.questions = questions;
        this.files = files;
        this.employees = employees;
        this.settings = settings;
        this.accessScope = accessScope;
        this.audit = audit;
        this.transactions = transactions;
        this.events = events;
        this.clock = clock;
    }

    /**
     * The caller's briefings: published ones, and archived ones they confirmed. Pending first by due date, then
     * confirmed ones, newest confirmation first.
     */
    @Transactional(readOnly = true)
    public MyBriefingListResponse list(@Nullable BriefingRecipientStatus status) {
        UUID me = accessScope.currentEmployeeId();
        List<BriefingRecipient> rows = recipients.findByEmployeeId(me);
        Map<UUID, Briefing> byId = briefings.findAllById(rows.stream().map(BriefingRecipient::getBriefingId).toList())
                .stream().collect(Collectors.toMap(Briefing::getId, Function.identity()));
        LocalDate today = companyToday();
        List<MyBriefingResponse> items = rows.stream()
                .filter(row -> listed(byId.get(row.getBriefingId()), row))
                .filter(row -> status == null || BriefingMapper.status(row) == status)
                .map(row -> {
                    Briefing briefing = byId.get(row.getBriefingId());
                    return BriefingMapper.mine(briefing, row, today, !questions.read(briefing.getQuestions()).isEmpty());
                })
                .sorted(Comparator.comparing((MyBriefingResponse item) -> item.status() == BriefingRecipientStatus.CONFIRMED)
                        .thenComparing(item -> item.status() == BriefingRecipientStatus.PENDING ? item.dueOn() : null,
                                Comparator.nullsLast(Comparator.<LocalDate>naturalOrder()))
                        .thenComparing(MyBriefingResponse::confirmedAt,
                                Comparator.nullsLast(Comparator.<Instant>reverseOrder()))
                        .thenComparing(MyBriefingResponse::title, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return new MyBriefingListResponse(items);
    }

    @Transactional(readOnly = true)
    public MyBriefingDetailResponse get(UUID briefingId) {
        UUID me = accessScope.currentEmployeeId();
        BriefingRecipient row = recipients.findByBriefingIdAndEmployeeId(briefingId, me)
                .orElseThrow(MyBriefingService::notFound);
        return detail(published(briefingId), row);
    }

    /**
     * Confirms the briefing. Every try counts as an attempt; wrong or missing answers give VALIDATION_FAILED with one
     * {@code answers.<questionId>} INCORRECT per question, and the attempt is kept. Confirming again changes nothing
     * (200); an archived briefing can't be confirmed (CONFLICT).
     */
    public MyBriefingDetailResponse confirm(UUID briefingId, BriefingConfirmRequest request) {
        UUID me = accessScope.currentEmployeeId();
        Outcome outcome = Objects.requireNonNull(transactions.execute(status -> confirmOnce(me, briefingId, request)));
        if (!outcome.wrong().isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Some answers are not correct.", outcome.wrong());
        }
        return Objects.requireNonNull(outcome.response());
    }

    private record Outcome(@Nullable MyBriefingDetailResponse response, List<ApiFieldError> wrong) {
    }

    private Outcome confirmOnce(UUID me, UUID briefingId, BriefingConfirmRequest request) {
        BriefingRecipient row = recipients.findForUpdate(briefingId, me).orElseThrow(MyBriefingService::notFound);
        Briefing briefing = published(briefingId);
        if (row.isConfirmed()) {
            return new Outcome(detail(briefing, row), List.of());
        }
        if (briefing.getStatus() == BriefingStatus.ARCHIVED) {
            throw ApiException.conflict("The briefing is archived.");
        }
        List<ApiFieldError> wrong = BriefingQuestions.wrongAnswers(questions.read(briefing.getQuestions()),
                request.answers());
        if (!wrong.isEmpty()) {
            row.failedAttempt();
            recipients.flush();
            return new Outcome(null, wrong);
        }
        row.confirm(clock.instant());
        recipients.flush();
        audit.record("BRIEFING_CONFIRMED", "BRIEFING", briefingId, me, Map.of("attempts", row.getAttempts()));
        if (recipients.countByBriefingIdAndConfirmedAtIsNull(briefingId) == 0) {
            events.publishEvent(new BriefingSettled(briefingId));
        }
        return new Outcome(detail(briefing, row), List.of());
    }

    /** The briefing's PDF for a recipient; audited like documents. */
    @Transactional(readOnly = true)
    public AttachmentFile attachment(UUID briefingId) {
        UUID me = accessScope.currentEmployeeId();
        if (recipients.findByBriefingIdAndEmployeeId(briefingId, me).isEmpty()) {
            throw notFound();
        }
        return files.open(published(briefingId), "RECIPIENT");
    }

    private MyBriefingDetailResponse detail(Briefing briefing, BriefingRecipient row) {
        List<BriefingQuestions.Stored> stored = questions.read(briefing.getQuestions());
        MyBriefingResponse summary = BriefingMapper.mine(briefing, row, companyToday(), !stored.isEmpty());
        return BriefingMapper.myDetail(summary, briefing, contact(briefing), stored,
                files.find(briefing.getAttachmentId()).orElse(null));
    }

    /** The contact's name comes from the employee record when one is set; the phone is the one written down. */
    private MyBriefingContact contact(Briefing briefing) {
        String name = briefing.getContactName();
        if (briefing.getContactEmployeeId() != null) {
            name = employees.find(briefing.getContactEmployeeId()).map(EmployeeInfo::displayName).orElse(name);
        }
        return new MyBriefingContact(Objects.requireNonNullElse(name, ""), briefing.getContactPhone());
    }

    /**
     * A briefing recipients may open: one that was published, also once archived (a draft archived unpublished has
     * no recipients and stays hidden).
     */
    private Briefing published(UUID briefingId) {
        return briefings.findById(briefingId).filter(found -> found.getPublishedAt() != null)
                .orElseThrow(MyBriefingService::notFound);
    }

    /** In the list: published briefings, and archived ones the employee confirmed. */
    private static boolean listed(@Nullable Briefing briefing, BriefingRecipient row) {
        return briefing != null && (briefing.getStatus() == BriefingStatus.PUBLISHED
                || (briefing.getStatus() == BriefingStatus.ARCHIVED && row.isConfirmed()));
    }

    private LocalDate companyToday() {
        return LocalDate.now(clock.withZone(ZoneId.of(settings.profile().defaultTimeZone())));
    }

    private static ApiException notFound() {
        return ApiException.notFound("Briefing not found.");
    }
}
