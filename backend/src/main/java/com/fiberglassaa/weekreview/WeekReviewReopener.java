package com.fiberglassaa.weekreview;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.events.AttendanceDaysChanged;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.WeekReviewReopened;
import com.fiberglassaa.weekreview.api.WeekReopenReason;
import com.fiberglassaa.weekreview.api.WeekReviewAction;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reopens approved weeks when their hours change afterwards: an approved time correction or attendance recorded or
 * resolved for one of their days. Runs after the change committed, in its own transaction; a failure is logged and
 * never reaches the request that made the change.
 */
@Component
class WeekReviewReopener {

    private static final Logger log = LoggerFactory.getLogger(WeekReviewReopener.class);

    private final WeekReviewRepository reviews;
    private final WeekReviewStepRepository steps;
    private final AuditService audit;
    private final ApplicationEventPublisher publisher;
    private final TransactionTemplate transaction;
    private final Clock clock;

    WeekReviewReopener(WeekReviewRepository reviews, WeekReviewStepRepository steps, AuditService audit,
                       ApplicationEventPublisher publisher, PlatformTransactionManager transactions, Clock clock) {
        this.reviews = reviews;
        this.steps = steps;
        this.audit = audit;
        this.publisher = publisher;
        this.transaction = new TransactionTemplate(transactions);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    @TransactionalEventListener
    void on(TimeCorrectionDecided event) {
        if (event.decision() == Decision.APPROVED) {
            safely(event.employeeId(), () -> reopen(event.employeeId(), Set.of(event.date()),
                    WeekReopenReason.CORRECTION_APPROVED));
        }
    }

    @TransactionalEventListener
    void on(AttendanceDaysChanged event) {
        safely(event.employeeId(), () -> reopen(event.employeeId(), event.workDates(),
                WeekReopenReason.ATTENDANCE_CHANGED));
    }

    private void reopen(UUID employeeId, Collection<LocalDate> days, WeekReopenReason reason) {
        Set<LocalDate> weeks = days.stream().map(day -> day.with(DayOfWeek.MONDAY)).collect(Collectors.toSet());
        Instant now = clock.instant();
        for (WeekReview review : reviews.findForUpdate(employeeId, weeks, WeekReviewStatus.APPROVED)) {
            review.reopen(reason, now);
            steps.save(new WeekReviewStep(review.getId(), WeekReviewAction.REOPENED, now, null, null, reason));
            audit.record("WEEK_REOPENED", "WEEK_REVIEW", review.getId(), employeeId,
                    Map.of("weekStart", review.getWeekStart().toString(), "reason", reason.name()));
            publisher.publishEvent(new WeekReviewReopened(employeeId, review.getWeekStart(), reason.name()));
        }
    }

    private void safely(UUID employeeId, Runnable action) {
        try {
            transaction.executeWithoutResult(status -> action.run());
        } catch (RuntimeException ex) {
            log.error("Could not reopen approved weeks of employee {}", employeeId, ex);
        }
    }
}
