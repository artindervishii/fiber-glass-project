package com.fiberglassaa.notifications;

import com.fiberglassaa.identity.NotificationCategory;
import java.util.Map;

/**
 * What a push is about, with its preference category and its generic, localised text. Push texts never
 * contain names, dates, leave types or anything medical: details are shown inside the app only.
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
    DAILY_LIMIT(NotificationCategory.CLOCK_OUT_REMINDERS,
            text("Working time", "Are you still working? Open the app to confirm."),
            text("Arbeitszeit", "Arbeitest du noch? Öffne die App, um es zu bestätigen."),
            text("Koha e punës", "A je ende duke punuar? Hap aplikacionin për ta konfirmuar.")),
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
            text("Problem me sinkronizimin", "Disa regjistrime kohe nuk u dërguan. Hap aplikacionin për t'i kontrolluar."));

    /** Title and body of a push in one language. */
    record Text(String title, String body) {
    }

    private final NotificationCategory category;
    private final Map<String, Text> texts;

    PushKind(NotificationCategory category, Text english, Text german, Text albanian) {
        this.category = category;
        this.texts = Map.of("en", english, "de", german, "sq", albanian);
    }

    NotificationCategory category() {
        return category;
    }

    /** Timer reminders still come through during quiet hours. */
    boolean ignoresQuietHours() {
        return category == NotificationCategory.CLOCK_OUT_REMINDERS;
    }

    /** The text in the employee's language ({@code en}, {@code de}, {@code sq}); English for anything else. */
    Text text(String language) {
        return texts.getOrDefault(language, texts.get("en"));
    }

    private static Text text(String title, String body) {
        return new Text(title, body);
    }
}
