package com.fiberglassaa.identity;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import jakarta.persistence.EntityManagerFactory;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The employee list's work schedule, supervisor and current attendance state, and the invitation filter. A caller
 * who reads every employee but the attendance of their own crew only sees the state of their crew.
 */
class EmployeeListDetailsTest extends AttendanceIntegrationTestBase {

    private static final String LIST = "/api/v1/employees";

    @Autowired
    MockMvc mvc;

    @Autowired
    TestTokens tokens;

    @Autowired
    RolePermissionService rolePermissions;

    @Autowired
    EntityManagerFactory entityManagerFactory;

    UUID crew;
    UUID otherCrew;
    UUID partTime;
    Account lead;
    Account coLead;
    Account otherLead;
    Account onBreak;
    Account idle;
    Account elsewhere;
    @Nullable String directoryRole;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-26T10:00");
        partTime = data.schedule(TestData.unique("Part time"), 360, 360, 360, 360, 360, 0, 0);
        crew = data.team(TestData.unique("Crew"), true);
        otherCrew = data.team(TestData.unique("Crew"), true);
        lead = data.account("SUPERVISOR", "EMPLOYEE");
        coLead = data.account("SUPERVISOR", "EMPLOYEE");
        otherLead = data.account("SUPERVISOR", "EMPLOYEE");
        data.supervisor(crew, lead.employeeId());
        data.supervisor(crew, coLead.employeeId());
        data.supervisor(otherCrew, otherLead.employeeId());
        onBreak = data.account("EMPLOYEE");
        idle = data.account("EMPLOYEE");
        elsewhere = data.account("EMPLOYEE");
        data.member(crew, onBreak.employeeId());
        data.member(crew, idle.employeeId());
        data.member(otherCrew, elsewhere.employeeId());
        jdbc.update("update employees set work_schedule_id = ? where id = ?", partTime, onBreak.employeeId());

        api.sync(onBreak, located(WORK_START, "2026-11-26T07:00", assignedJobSite(onBreak.employeeId())),
                event(BREAK_START, "2026-11-26T09:45"));
        api.sync(elsewhere, located(WORK_START, "2026-11-26T07:00", assignedJobSite(elsewhere.employeeId())));
    }

    @AfterEach
    void removeRole() {
        if (directoryRole != null) {
            jdbc.update("delete from role_permissions where role_id = (select id from roles where code = ?)",
                    directoryRole);
            jdbc.update("delete from user_roles where role_id = (select id from roles where code = ?)", directoryRole);
            jdbc.update("delete from roles where code = ?", directoryRole);
            rolePermissions.reload();
        }
    }

    @Test
    void rowsCarryScheduleSupervisorAndTheStateOnlyWhereTheCallerMayReadAttendance() throws Exception {
        // Reads every employee's profile, but attendance only of the crew they supervise.
        String bearer = api.bearer(lead, "SUPERVISOR", "EMPLOYEE", directoryRole());
        Account firstLead = Stream.of(lead, coLead).min(Comparator.comparing(Account::employeeNumber)).orElseThrow();

        String own = api.fetch(bearer, LIST + "?teamId={team}", crew);
        assertThat(AttendanceTestClient.<Integer>read(own, "$.totalItems")).isEqualTo(2);
        assertThat(row(own, onBreak)).containsEntry("attendanceState", "ON_BREAK")
                .containsEntry("workSchedule", Map.of("id", partTime.toString(), "name", scheduleName(partTime),
                        "weeklyMinutes", 1800))
                .containsEntry("supervisor", Map.of("id", firstLead.employeeId().toString(),
                        "employeeNumber", firstLead.employeeNumber(), "displayName", "Test " + firstLead.employeeNumber()));
        assertThat(row(own, idle)).containsEntry("attendanceState", "NOT_WORKING")
                .containsEntry("workSchedule", Map.of("id", TestData.DEFAULT_SCHEDULE.toString(),
                        "name", scheduleName(TestData.DEFAULT_SCHEDULE),
                        "weeklyMinutes", weeklyMinutes(TestData.DEFAULT_SCHEDULE)));

        // Another crew: profile, schedule and supervisor, but no attendance state although they are working.
        Map<String, Object> other = row(api.fetch(bearer, LIST + "?teamId={team}", otherCrew), elsewhere);
        assertThat(other).doesNotContainKey("attendanceState");
        assertThat(other.get("supervisor")).isEqualTo(Map.of("id", otherLead.employeeId().toString(),
                "employeeNumber", otherLead.employeeNumber(), "displayName", "Test " + otherLead.employeeNumber()));

        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");
        assertThat(row(api.fetch(hr, LIST + "?teamId={team}", otherCrew), elsewhere))
                .containsEntry("attendanceState", "WORKING");

        // A plain supervisor lists nobody of another crew.
        String otherBearer = api.bearer(otherLead, "SUPERVISOR", "EMPLOYEE");
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(otherBearer, LIST + "?teamId={team}", crew),
                "$.totalItems")).isZero();
    }

    @Test
    void aPageNeedsTheSameNumberOfQueriesWhateverItsSize() throws Exception {
        // Three more crew members, each with a schedule of their own and one of them at work.
        for (int i = 0; i < 3; i++) {
            Account member = data.account("EMPLOYEE");
            data.member(crew, member.employeeId());
            jdbc.update("update employees set work_schedule_id = ? where id = ?",
                    data.schedule(TestData.unique("Schedule"), 480, 480, 480, 480, 0, 0, 0), member.employeeId());
            if (i == 0) {
                api.sync(member, located(WORK_START, "2026-11-26T07:00", assignedJobSite(member.employeeId())));
            }
        }
        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");
        api.fetch(hr, LIST + "?teamId={team}", crew);

        long large = statements(hr, crew, 5);
        long small = statements(hr, otherCrew, 1);
        assertThat(small).isPositive();
        assertThat(large).isEqualTo(small);
    }

    @Test
    void filtersByTheNewestInvitationsStatus() throws Exception {
        UUID team = data.team(TestData.unique("Crew"), true);
        Instant now = clock.instant();
        Account pending = member(team);
        invite(pending, now.minus(Duration.ofHours(1)), now.plus(Duration.ofDays(6)), null, null);
        Account accepted = member(team);
        invite(accepted, now.minus(Duration.ofDays(2)), now.plus(Duration.ofDays(5)), now.minus(Duration.ofDays(1)),
                null);
        Account revoked = member(team);
        invite(revoked, now.minus(Duration.ofDays(2)), now.plus(Duration.ofDays(5)), null, now.minus(Duration.ofDays(1)));
        Account expired = member(team);
        invite(expired, now.minus(Duration.ofDays(9)), now.minus(Duration.ofDays(2)), null, null);
        // Invited again after the first link ran out: the newest invitation counts.
        Account reinvited = member(team);
        invite(reinvited, now.minus(Duration.ofDays(9)), now.minus(Duration.ofDays(2)), null, null);
        invite(reinvited, now.minus(Duration.ofHours(2)), now.plus(Duration.ofDays(6)), null, null);
        Account oneTimePassword = member(team);
        UUID noAccount = data.employee(TestData.unique("N"));
        data.member(team, noAccount);
        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");

        assertThat(ids(hr, team, "PENDING")).containsExactlyInAnyOrder(id(pending), id(reinvited));
        assertThat(ids(hr, team, "ACCEPTED")).containsExactly(id(accepted));
        assertThat(ids(hr, team, "REVOKED")).containsExactly(id(revoked));
        assertThat(ids(hr, team, "EXPIRED")).containsExactly(id(expired));
        assertThat(ids(hr, team, "NONE")).containsExactlyInAnyOrder(id(oneTimePassword), noAccount.toString());
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(hr, LIST + "?teamId={team}", team), "$.totalItems"))
                .isEqualTo(7);

        api.getRaw(hr, LIST + "?invitation=SENT").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("invitation"));
        mvc.perform(get(LIST).param("invitation", "PENDING")).andExpect(status().isUnauthorized());
        mvc.perform(get(LIST).param("invitation", "PENDING").header(HttpHeaders.AUTHORIZATION,
                        TestTokens.bearer(tokens.appAccessToken(lead.userId(), lead.employeeId(), "SUPERVISOR"))))
                .andExpect(status().isForbidden());
    }

    /** JDBC statements Hibernate prepares for one page of the team's list, which must have {@code rows} rows. */
    private long statements(String bearer, UUID team, int rows) throws Exception {
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        boolean enabled = statistics.isStatisticsEnabled();
        statistics.setStatisticsEnabled(true);
        try {
            statistics.clear();
            String page = api.fetch(bearer, LIST + "?teamId={team}", team);
            long prepared = statistics.getPrepareStatementCount();
            assertThat(AttendanceTestClient.<Integer>read(page, "$.totalItems")).isEqualTo(rows);
            return prepared;
        } finally {
            statistics.setStatisticsEnabled(enabled);
        }
    }

    private String directoryRole() {
        directoryRole = TestData.unique("DIRECTORY").toUpperCase(Locale.ROOT).replace('-', '_');
        jdbc.update("insert into roles (code, name) values (?, ?)", directoryRole, directoryRole);
        jdbc.update("""
                insert into role_permissions (role_id, permission_id)
                select r.id, p.id from roles r, permissions p where r.code = ? and p.code = 'employees.read.all'""",
                directoryRole);
        rolePermissions.reload();
        return directoryRole;
    }

    private Account member(UUID team) {
        Account account = data.account("EMPLOYEE");
        data.member(team, account.employeeId());
        return account;
    }

    private void invite(Account account, Instant createdAt, Instant expiresAt, @Nullable Instant usedAt,
                        @Nullable Instant revokedAt) {
        jdbc.update("""
                insert into password_tokens (user_id, purpose, token_hash, sent_to, language, created_at, expires_at,
                                             used_at, revoked_at)
                values (?, 'INVITATION', ?, ?, 'en', ?, ?, ?, ?)""",
                account.userId(), UUID.randomUUID().toString().replace("-", ""), account.email(),
                Timestamp.from(createdAt), Timestamp.from(expiresAt), usedAt == null ? null : Timestamp.from(usedAt),
                revokedAt == null ? null : Timestamp.from(revokedAt));
    }

    private List<String> ids(String bearer, UUID team, String invitation) throws Exception {
        return AttendanceTestClient.read(api.fetch(bearer, LIST + "?teamId={team}&invitation={status}", team,
                invitation), "$.items[*].id");
    }

    private static String id(Account account) {
        return account.employeeId().toString();
    }

    private static Map<String, Object> row(String page, Account employee) {
        List<Map<String, Object>> rows = AttendanceTestClient.read(page,
                "$.items[?(@.id == '" + employee.employeeId() + "')]");
        assertThat(rows).hasSize(1);
        return rows.getFirst();
    }

    private String scheduleName(UUID schedule) {
        return jdbc.queryForObject("select name from work_schedules where id = ?", String.class, schedule);
    }

    private int weeklyMinutes(UUID schedule) {
        Integer minutes = jdbc.queryForObject(
                "select coalesce(sum(target_minutes), 0) from work_schedule_days where work_schedule_id = ?",
                Integer.class, schedule);
        return minutes == null ? 0 : minutes;
    }
}
