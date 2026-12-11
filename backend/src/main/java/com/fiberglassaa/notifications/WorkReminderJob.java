package com.fiberglassaa.notifications;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs the work reminders about every minute and removes old records at night (scheduling is off in tests). */
@Component
class WorkReminderJob {

    /** Records are only needed while their work day can still be due (two days); a few weeks help support. */
    static final int KEEP_DAYS = 60;

    private final WorkReminders reminders;
    private final Clock clock;

    WorkReminderJob(WorkReminders reminders, Clock clock) {
        this.reminders = reminders;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.work-reminders.interval:PT1M}",
            initialDelayString = "${app.work-reminders.initial-delay:PT30S}")
    void sendDueReminders() {
        reminders.sendDue();
    }

    @Scheduled(cron = "${app.work-reminders.cleanup-cron:0 55 3 * * *}")
    void deleteOldRecords() {
        reminders.deleteOlderThan(LocalDate.now(clock.withZone(ZoneOffset.UTC)).minusDays(KEEP_DAYS));
    }
}
