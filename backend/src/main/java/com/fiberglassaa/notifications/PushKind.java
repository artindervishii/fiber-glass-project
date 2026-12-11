package com.fiberglassaa.notifications;

import com.fiberglassaa.identity.NotificationCategory;
import java.util.Map;
import org.jspecify.annotations.Nullable;

/**
 * What a push is about, with its preference category and its generic, localised text. Push texts never
 * contain names, dates, leave types or anything medical: details are shown inside the app only. The one
 * exception is an announcement, whose push names the title the publisher wrote for all its recipients
 * (never the body). Work reminders take their texts from {@code notifications/push-messages*.properties}.
 */
enum PushKind {
    LEAVE_UPDATE(NotificationCategory.LEAVE_UPDATES,
            text("Leave request", "Your leave request was updated."),
            text("Urlaubsantrag", "Dein Antrag wurde aktualisiert."),
            text("Kërkesë për pushim", "Kërkesa jote u përditësua.")),
    CORRECTION_UPDATE(NotificationCategory.CORRECTION_UPDATES,
            text("Time correction", "Your time correction was updated."),
            text("Zeitkorrektur", "Deine Zeitkorrektur wurde aktualisiert."),
            text("Korrigjim i kohës", "Korrigjimi yt i kohës u përditësua.")),
    MISSED_CLOCK_OUT(NotificationCategory.CLOCK_OUT_REMINDERS,
            text("Working time", "A working day has no clock-out. Open the app to check."),
            text("Arbeitszeit", "Ein Arbeitstag hat kein Arbeitsende. Öffne die App, um es zu prüfen."),
            text("Koha e punës", "Një ditë pune nuk ka orar mbarimi. Hap aplikacionin për ta kontrolluar.")),
    ANNOUNCEMENT(NotificationCategory.COMPANY_NEWS,
            text("Company news", "There is a new company announcement."),
            text("Firmennews", "Es gibt eine neue Mitteilung der Firma."),
            text("Lajme nga kompania", "Ka një njoftim të ri nga kompania.")),
    TEAM_UPDATE(NotificationCategory.COMPANY_NEWS,
            text("Team update", "There is a new update for your team."),
            text("Team-Update", "Es gibt Neuigkeiten für dein Team."),
            text("Njoftim për ekipin", "Ka një njoftim të ri për ekipin tënd.")),
    SYNC_PROBLEM(NotificationCategory.SYNC_PROBLEMS,
            text("Sync problem", "Some time entries could not be sent. Open the app to check."),
            text("Synchronisierung", "Einige Zeiteinträge konnten nicht gesendet werden. Öffne die App, um sie zu prüfen."),
            text("Problem me sinkronizimin", "Disa regjistrime kohe nuk u dërguan. Hap aplikacionin për t'i kontrolluar.")),
    WEEK_REVIEW(NotificationCategory.CORRECTION_UPDATES,
            text("Question about your hours", "You have a question about your working hours. Open the app to read it."),
            text("Frage zu deinen Stunden", "Es gibt eine Frage zu deinen Arbeitszeiten. Öffne die App, um sie zu lesen."),
            text("Pyetje për orët e tua", "Ke një pyetje për orët e tua të punës. Hap aplikacionin për ta lexuar.")),
    SAFETY_BRIEFING(NotificationCategory.COMPANY_NEWS,
            text("Safety briefing", "You have a safety briefing to confirm."),
            text("Sicherheitsunterweisung", "Du hast eine Sicherheitsunterweisung zu bestätigen."),
            text("Udhëzim sigurie", "Ke një udhëzim sigurie për të konfirmuar.")),
    QUALIFICATION(NotificationCategory.COMPANY_NEWS,
            text("Qualifications", "A qualification of yours needs attention."),
            text("Qualifikationen", "Eine deiner Qualifikationen braucht Aufmerksamkeit."),
            text("Kualifikimet", "Një nga kualifikimet e tua kërkon vëmendje.")),
    WORK_REMINDER_CLOCK_IN(NotificationCategory.WORK_REMINDERS, "workReminder.clockIn"),
    WORK_REMINDER_CLOCK_IN_FOLLOW_UP(NotificationCategory.WORK_REMINDERS, "workReminder.clockInFollowUp"),
    WORK_REMINDER_CLOCK_OUT(NotificationCategory.WORK_REMINDERS, "workReminder.clockOut"),
    WORK_REMINDER_CLOCK_OUT_FOLLOW_UP(NotificationCategory.WORK_REMINDERS, "workReminder.clockOutFollowUp");

    /** The Android channel of work reminders ("Work reminders"); the app creates it. */
    static final String WORK_REMINDERS_CHANNEL = "work-reminders";

    /** Title and body of a push in one language. */
    record Text(String title, String body) {
    }

    private final NotificationCategory category;
    private final Map<String, Text> texts;

    PushKind(NotificationCategory category, Text english, Text german, Text albanian) {
        this.category = category;
        this.texts = Map.of("en", english, "de", german, "sq", albanian);
    }

    /** Texts from the push message bundles: {@code <messageKey>.title} and {@code <messageKey>.body}. */
    PushKind(NotificationCategory category, String messageKey) {
        this.category = category;
        this.texts = PushTexts.load(messageKey);
    }

    NotificationCategory category() {
        return category;
    }

    /** Announcement pushes show the announcement's title below the generic heading. */
    boolean showsTitle() {
        return this == ANNOUNCEMENT || this == TEAM_UPDATE;
    }

    /**
     * Timer reminders still come through during quiet hours, and so do work reminders: they come at the worker's own
     * scheduled start and end.
     */
    boolean ignoresQuietHours() {
        return category == NotificationCategory.CLOCK_OUT_REMINDERS || category == NotificationCategory.WORK_REMINDERS;
    }

    /** The Android channel the push rings on; absent for the app's default channel. */
    @Nullable String channelId() {
        return category == NotificationCategory.WORK_REMINDERS ? WORK_REMINDERS_CHANNEL : null;
    }

    /** The text in the employee's language ({@code en}, {@code de}, {@code sq}); English for anything else. */
    Text text(String language) {
        return texts.getOrDefault(language, texts.get("en"));
    }

    private static Text text(String title, String body) {
        return new Text(title, body);
    }
}
