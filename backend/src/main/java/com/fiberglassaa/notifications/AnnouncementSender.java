package com.fiberglassaa.notifications;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends scheduled announcements once they are due. Due rows are locked while they are sent and rows another
 * server holds are skipped, so several servers never send one twice; a change by a publisher waits for the lock.
 */
@Component
class AnnouncementSender {

    private static final int BATCH = 20;

    private final AnnouncementService announcements;
    private final TransactionTemplate transactions;

    AnnouncementSender(AnnouncementService announcements, TransactionTemplate transactions) {
        this.announcements = announcements;
        this.transactions = transactions;
    }

    @Scheduled(fixedDelayString = "${app.announcements.send-interval:PT30S}")
    void sendDue() {
        Integer sent;
        do {
            sent = transactions.execute(status -> announcements.sendDue(BATCH));
        } while (sent != null && sent == BATCH);
    }
}
