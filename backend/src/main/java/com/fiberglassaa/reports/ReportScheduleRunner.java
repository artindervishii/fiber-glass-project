package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportParameters;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Queues due scheduled exports. Each run's period is taken from the day it was due (in the schedule's time zone), so
 * a run caught up after downtime still covers the period it was meant for; missed runs are not repeated. Due
 * schedules are locked while queued, so several servers never queue the same run twice.
 */
@Component
class ReportScheduleRunner {

    private static final Logger log = LoggerFactory.getLogger(ReportScheduleRunner.class);
    private static final int BATCH = 20;

    private final ReportScheduleRepository schedules;
    private final ReportExportService exports;
    private final TransactionTemplate transactions;
    private final JsonMapper json;
    private final Clock clock;

    ReportScheduleRunner(ReportScheduleRepository schedules, ReportExportService exports,
                         TransactionTemplate transactions, JsonMapper json, Clock clock) {
        this.schedules = schedules;
        this.exports = exports;
        this.transactions = transactions;
        this.json = json;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.reports.schedule-interval:PT1M}")
    void runDue() {
        Instant now = clock.instant();
        Integer queued;
        do {
            queued = transactions.execute(status -> queueBatch(now));
        } while (queued != null && queued == BATCH);
    }

    private int queueBatch(Instant now) {
        List<ReportSchedule> due = schedules.lockDue(now, BATCH);
        for (ReportSchedule schedule : due) {
            ZoneId zone = ZoneId.of(schedule.getTimeZone());
            Instant dueAt = schedule.getNextRunAt() != null ? schedule.getNextRunAt() : now;
            LocalDate runDate = dueAt.atZone(zone).toLocalDate();
            ReportParameters stored = json.readValue(schedule.getParameters(), ReportParameters.class);
            UUID exportId = exports.queueScheduled(schedule,
                    ScheduleCalendar.resolve(stored, schedule.getPeriod(), runDate), now);
            schedule.ran(exportId, now, ScheduleCalendar.nextRun(schedule.getFrequency(), schedule.getDayOfWeek(),
                    schedule.getDayOfMonth(), schedule.getTimeOfDay(), zone, now));
            log.info("Scheduled export {} queued as {}", schedule.getId(), exportId);
        }
        return due.size();
    }
}
