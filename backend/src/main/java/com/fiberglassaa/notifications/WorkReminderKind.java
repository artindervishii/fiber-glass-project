package com.fiberglassaa.notifications;

/** The four reminders a scheduled work day can bring, each sent at most once per employee and work day. */
enum WorkReminderKind {
    /** At the scheduled start, while the worker has not clocked in. */
    CLOCK_IN(PushKind.WORK_REMINDER_CLOCK_IN),
    /** One follow-up interval after the start, if the worker still has not clocked in. */
    CLOCK_IN_FOLLOW_UP(PushKind.WORK_REMINDER_CLOCK_IN_FOLLOW_UP),
    /** At the scheduled end, while the worker's session is still open. */
    CLOCK_OUT(PushKind.WORK_REMINDER_CLOCK_OUT),
    /** One follow-up interval after the end, if the session is still open. Afterwards the daily-limit flow takes over. */
    CLOCK_OUT_FOLLOW_UP(PushKind.WORK_REMINDER_CLOCK_OUT_FOLLOW_UP);

    private final PushKind push;

    WorkReminderKind(PushKind push) {
        this.push = push;
    }

    PushKind push() {
        return push;
    }
}
