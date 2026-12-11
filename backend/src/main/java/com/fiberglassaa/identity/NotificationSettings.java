package com.fiberglassaa.identity;

/** Notification switches as stored by PUT /me/preferences, or the defaults when nothing is stored. */
public record NotificationSettings(
        boolean leaveUpdates,
        boolean correctionUpdates,
        boolean clockOutReminders,
        boolean companyNews,
        boolean syncProblems,
        boolean workReminders,
        QuietHoursWindow quietHours) {

    public boolean wants(NotificationCategory category) {
        return switch (category) {
            case LEAVE_UPDATES -> leaveUpdates;
            case CORRECTION_UPDATES -> correctionUpdates;
            case CLOCK_OUT_REMINDERS -> clockOutReminders;
            case COMPANY_NEWS -> companyNews;
            case SYNC_PROBLEMS -> syncProblems;
            case WORK_REMINDERS -> workReminders;
        };
    }

    static NotificationSettings of(UserPreferences preferences) {
        return new NotificationSettings(preferences.isLeaveUpdates(), preferences.isCorrectionUpdates(),
                preferences.isClockOutReminders(), preferences.isCompanyNews(), preferences.isSyncProblems(),
                preferences.isWorkReminders(), new QuietHoursWindow(preferences.isQuietHoursEnabled(), preferences.getQuietHoursStart(),
                        preferences.getQuietHoursEnd()));
    }
}
