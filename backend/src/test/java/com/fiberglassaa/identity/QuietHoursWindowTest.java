package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class QuietHoursWindowTest {

    private final QuietHoursWindow overnight = new QuietHoursWindow(true, LocalTime.of(20, 0), LocalTime.of(5, 30));

    @Test
    void windowAcrossMidnight() {
        assertThat(overnight.contains(LocalTime.of(19, 59))).isFalse();
        assertThat(overnight.contains(LocalTime.of(20, 0))).isTrue();
        assertThat(overnight.contains(LocalTime.of(23, 30))).isTrue();
        assertThat(overnight.contains(LocalTime.of(5, 29))).isTrue();
        assertThat(overnight.contains(LocalTime.of(5, 30))).isFalse();
        assertThat(overnight.contains(LocalTime.NOON)).isFalse();
    }

    @Test
    void windowWithinOneDayAndDisabledWindow() {
        QuietHoursWindow lunch = new QuietHoursWindow(true, LocalTime.of(12, 0), LocalTime.of(13, 0));
        assertThat(lunch.contains(LocalTime.of(12, 30))).isTrue();
        assertThat(lunch.contains(LocalTime.of(13, 0))).isFalse();
        assertThat(new QuietHoursWindow(false, LocalTime.of(20, 0), LocalTime.of(5, 30)).contains(LocalTime.of(22, 0)))
                .isFalse();
    }

    @Test
    void quietHoursAreCheckedInTheEmployeesTimeZone() {
        EmployeePreferences berlin = new EmployeePreferences(UUID.randomUUID(), "de", ZoneId.of("Europe/Berlin"),
                new NotificationSettings(true, true, true, true, true, true, overnight));

        // 19:30 UTC is 20:30 in Berlin in winter.
        assertThat(berlin.inQuietHours(Instant.parse("2026-11-30T19:30:00Z"))).isTrue();
        assertThat(berlin.inQuietHours(Instant.parse("2026-11-30T18:30:00Z"))).isFalse();
    }
}
