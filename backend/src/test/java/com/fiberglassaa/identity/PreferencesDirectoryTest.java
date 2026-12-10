package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.common.error.ApiException;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class PreferencesDirectoryTest {

    @Autowired
    PreferencesDirectory directory;

    @Autowired
    TestData data;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void returnsWhatTheEmployeeSaved() {
        Account account = data.account("EMPLOYEE");
        jdbc.update("""
                insert into user_preferences (user_id, language, notify_company_news, quiet_hours_enabled,
                                              quiet_hours_start, quiet_hours_end)
                values (?, 'sq', false, true, '21:00', '06:00')""", account.userId());

        EmployeePreferences prefs = directory.get(account.employeeId());

        assertThat(directory.language(account.employeeId())).isEqualTo("sq");
        assertThat(prefs.timeZone()).isEqualTo(ZoneId.of("Europe/Berlin"));
        assertThat(prefs.notifications().wants(NotificationCategory.COMPANY_NEWS)).isFalse();
        assertThat(prefs.notifications().wants(NotificationCategory.LEAVE_UPDATES)).isTrue();
        assertThat(prefs.notifications().quietHours())
                .isEqualTo(new QuietHoursWindow(true, LocalTime.of(21, 0), LocalTime.of(6, 0)));
    }

    @Test
    void defaultsWhenNothingIsStoredOrThereIsNoAccount() {
        Account withoutPreferences = data.account("EMPLOYEE");
        UUID withoutAccount = data.employee(TestData.unique("NOACC"));

        Map<UUID, EmployeePreferences> batch = directory.forEmployees(
                List.of(withoutPreferences.employeeId(), withoutAccount, UUID.randomUUID()));

        assertThat(batch).containsOnlyKeys(withoutPreferences.employeeId(), withoutAccount);
        for (EmployeePreferences prefs : batch.values()) {
            assertThat(prefs.language()).isEqualTo("de");
            assertThat(prefs.notifications()).isEqualTo(new NotificationSettings(true, true, true, true, true, true,
                    new QuietHoursWindow(false, LocalTime.of(20, 0), LocalTime.of(5, 30))));
        }
        assertThat(jdbc.queryForObject("select count(*) from user_preferences where user_id = ?", Integer.class,
                withoutPreferences.userId())).isZero();
    }

    @Test
    void unknownEmployeeIsNotFound() {
        assertThatThrownBy(() -> directory.language(UUID.randomUUID())).isInstanceOf(ApiException.class);
        assertThat(directory.forEmployees(List.of())).isEmpty();
    }
}
