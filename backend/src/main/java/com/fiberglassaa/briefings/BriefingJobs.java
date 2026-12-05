package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingStatus;
import com.fiberglassaa.common.events.BriefingOverdue;
import com.fiberglassaa.common.events.BriefingReminderDue;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The daily briefing check, in the company time zone, over published briefings:
 * <ul>
 *   <li>pending recipients are reminded from 3 days before the due date and on the first overdue day, once each
 *       (flags on the recipient row; a due-date change clears them). People added within that window already got
 *       the assignment notice and are not reminded again;</li>
 *   <li>while recipients are overdue, holders of briefings.manage get one dashboard alert per briefing and day;</li>
 *   <li>a repeating briefing whose next round is due gets it, published to its audience as it is now. Archived
 *       briefings don't repeat.</li>
 * </ul>
 * Each briefing runs in its own transactions, so one failing doesn't stop the others, and running twice changes
 * nothing.
 */
@Component
class BriefingJobs {

    private static final Logger log = LoggerFactory.getLogger(BriefingJobs.class);
    /** Days before the due date of the "due soon" reminder. */
    static final int DUE_SOON_DAYS = 3;

    private final BriefingRepository briefings;
    private final BriefingRecipientRepository recipients;
    private final BriefingService service;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transactions;
    private final Clock clock;

    BriefingJobs(BriefingRepository briefings, BriefingRecipientRepository recipients, BriefingService service,
                 ApplicationEventPublisher events, TransactionTemplate transactions, Clock clock) {
        this.briefings = briefings;
        this.recipients = recipients;
        this.service = service;
        this.events = events;
        this.transactions = transactions;
        this.clock = clock;
    }

    /** What one run did: employees reminded, alerts raised, next rounds published. */
    record Result(int reminded, int alerts, int rounds) {
    }

    @Scheduled(cron = "${app.briefings.reminder-cron:0 10 6 * * *}")
    public void scheduled() {
        Result result = run();
        if (result.reminded() + result.alerts() + result.rounds() > 0) {
            log.info("Briefing check: {} reminders, {} alerts, {} new rounds", result.reminded(), result.alerts(),
                    result.rounds());
        }
    }

    Result run() {
        ZoneId zone = service.companyZone();
        LocalDate today = LocalDate.now(clock.withZone(zone));
        int reminded = 0;
        int alerts = 0;
        int rounds = 0;
        for (UUID briefingId : briefings.findIdsByStatus(BriefingStatus.PUBLISHED)) {
            try {
                int[] done = transactions.execute(status -> remindAndAlert(briefingId, today, zone));
                if (done != null) {
                    reminded += done[0];
                    alerts += done[1];
                }
                Boolean published = transactions.execute(status -> nextRound(briefingId, today, zone));
                if (Boolean.TRUE.equals(published)) {
                    rounds++;
                }
            } catch (RuntimeException ex) {
                log.error("Briefing check failed for briefing {}", briefingId, ex);
            }
        }
        return new Result(reminded, alerts, rounds);
    }

    /** Returns {reminded employees, alerts raised}. */
    private int[] remindAndAlert(UUID briefingId, LocalDate today, ZoneId zone) {
        Briefing briefing = briefings.findById(briefingId).orElse(null);
        if (briefing == null || briefing.getStatus() != BriefingStatus.PUBLISHED) {
            return new int[] {0, 0};
        }
        Instant now = clock.instant();
        LocalDate dueOn = briefing.getDueOn();
        int reminded = 0;
        LocalDate dueSoonFrom = dueOn.minusDays(DUE_SOON_DAYS);
        if (!today.isBefore(dueSoonFrom) && !today.isAfter(dueOn)) {
            Instant windowStart = dueSoonFrom.atStartOfDay(zone).toInstant();
            reminded += remind(briefing, recipients.markDueSoonReminded(briefingId, windowStart, now),
                    "DUE_SOON:" + dueOn);
        }
        int alerts = 0;
        if (BriefingSchedule.overdue(false, dueOn, today)) {
            Instant firstOverdueDay = dueOn.plusDays(1).atStartOfDay(zone).toInstant();
            reminded += remind(briefing, recipients.markOverdueReminded(briefingId, firstOverdueDay, now),
                    "OVERDUE:" + dueOn);
            long overdue = recipients.countByBriefingIdAndConfirmedAtIsNull(briefingId);
            if (overdue > 0 && briefings.markOverdueAlerted(briefingId, today) == 1) {
                events.publishEvent(new BriefingOverdue(briefingId, briefing.getTitle(), dueOn,
                        Math.toIntExact(overdue), today));
                alerts++;
            }
        }
        return new int[] {reminded, alerts};
    }

    private boolean nextRound(UUID briefingId, LocalDate today, ZoneId zone) {
        Briefing briefing = briefings.findById(briefingId).orElse(null);
        if (briefing == null || briefing.getStatus() != BriefingStatus.PUBLISHED
                || briefing.getPublishedAt() == null) {
            return false;
        }
        LocalDate publishedOn = briefing.getPublishedAt().atZone(zone).toLocalDate();
        if (!BriefingSchedule.roundDue(publishedOn, briefing.getRepeatEveryMonths(), today)
                || briefings.existsByPreviousBriefingId(briefingId)) {
            return false;
        }
        LocalDate dueOn = BriefingSchedule.successorDueOn(publishedOn, briefing.getDueOn(), today);
        if (!service.publishNextRound(briefing, dueOn)) {
            log.warn("Next round of briefing {} not published: its audience has no active employees", briefingId);
            return false;
        }
        return true;
    }

    private int remind(Briefing briefing, List<UUID> employeeIds, String occasion) {
        if (employeeIds.isEmpty()) {
            return 0;
        }
        events.publishEvent(new BriefingReminderDue(briefing.getId(), briefing.getTitle(), briefing.getDueOn(),
                employeeIds, occasion));
        return employeeIds.size();
    }
}
