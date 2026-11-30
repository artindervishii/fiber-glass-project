package com.fiberglassaa.notifications;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs the push dispatcher on a schedule while push is configured (scheduling is off in tests). */
@Component
class PushJobs {

    private final PushDispatcher dispatcher;

    PushJobs(PushDispatcher dispatcher) {
        this.dispatcher = dispatcher;
    }

    @Scheduled(fixedDelayString = "${app.push.dispatch-interval:PT5S}")
    void sendQueuedPushes() {
        if (dispatcher.enabled()) {
            dispatcher.dispatch();
        }
    }

    @Scheduled(fixedDelayString = "${app.push.receipt-interval:PT15M}")
    void checkReceipts() {
        if (dispatcher.enabled()) {
            dispatcher.checkReceipts();
        }
    }
}
