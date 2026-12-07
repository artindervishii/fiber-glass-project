package com.fiberglassaa;

import java.time.Duration;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Inserts rows directly for integration tests. Rows are committed unless the test is @Transactional,
 * so tests that commit use {@link #unique(String)} values.
 */
@TestComponent
public class TestData {

    public static final UUID DEFAULT_SCHEDULE = UUID.fromString("0193a000-0000-7000-8000-000000000001");
    public static final String PASSWORD = "correct-horse-42";

    /**
     * Test employees exist long before the days tests look at (days before an employee's record was created have no
     * target), and inactive ones were deactivated when they were inserted ({@code DEACTIVATED} takes the active
     * flag).
     */
    private static final String CREATED = "now() - interval '10 years'";
    private static final String DEACTIVATED = "case when ? then null else now() end";

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private String passwordHash;

    public TestData(JdbcTemplate jdbc, PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
    }

    /** A login account with an employee record, password {@link #PASSWORD}. */
    public record Account(UUID userId, UUID employeeId, String employeeNumber, String email) {
    }

    public static String unique(String prefix) {
        return prefix + "-" + Long.toHexString(ThreadLocalRandom.current().nextLong() & 0xffffffffffL);
    }

    public Account account(String... roles) {
        return account(true, roles);
    }

    public Account account(boolean active, String... roles) {
        String number = unique("T");
        String email = number.toLowerCase() + "@example.test";
        UUID userId = UUID.randomUUID();
        jdbc.update("insert into users (id, email, password_hash, status) values (?, ?, ?, ?)", userId, email,
                hash(), active ? "ACTIVE" : "DISABLED");
        for (String role : roles) {
            jdbc.update("insert into user_roles (user_id, role_id) select ?, id from roles where code = ?", userId, role);
        }
        UUID employeeId = UUID.randomUUID();
        jdbc.update("""
                insert into employees (id, user_id, employee_number, first_name, last_name, email, time_zone,
                                       holiday_region, work_schedule_id, active, created_at, deactivated_at)
                values (?, ?, ?, 'Test', ?, ?, 'Europe/Berlin', 'DE-SN', ?, ?, %s, %s)""".formatted(CREATED, DEACTIVATED),
                employeeId, userId, number, number, email, DEFAULT_SCHEDULE, active, active);
        return new Account(userId, employeeId, number, email);
    }

    /**
     * Turns {@link #PASSWORD} into a temporary password from an administrator, as after creating the account with
     * one: it must be changed at the next sign-in and stops working after {@code validFor} (negative: expired).
     */
    public void temporaryPassword(UUID userId, Duration validFor) {
        jdbc.update("""
                update users set password_state = 'TEMPORARY', must_change_password = true,
                                 temporary_password_expires_at = now() + make_interval(secs => ?)
                where id = ?""", (double) validFor.toSeconds(), userId);
    }

    /** A login account without an employee record. */
    public UUID userWithoutEmployee(String email, String... roles) {
        UUID userId = UUID.randomUUID();
        jdbc.update("insert into users (id, email, password_hash, status) values (?, ?, ?, 'ACTIVE')", userId, email, hash());
        for (String role : roles) {
            jdbc.update("insert into user_roles (user_id, role_id) select ?, id from roles where code = ?", userId, role);
        }
        return userId;
    }

    public UUID employee(String number) {
        return employee(number, DEFAULT_SCHEDULE, "DE-SN", true);
    }

    public UUID employee(String number, UUID scheduleId, String region, boolean active) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into employees (id, employee_number, first_name, last_name, time_zone, holiday_region,
                                       work_schedule_id, active, created_at, deactivated_at)
                values (?, ?, 'Test', ?, 'Europe/Berlin', ?, ?, ?, %s, %s)""".formatted(CREATED, DEACTIVATED),
                id, number, number, region, scheduleId, active, active);
        return id;
    }

    public UUID team(String name, boolean active) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into teams (id, name, active) values (?, ?, ?)", id, name, active);
        return id;
    }

    public void member(UUID teamId, UUID employeeId) {
        jdbc.update("insert into team_members (team_id, employee_id) values (?, ?)", teamId, employeeId);
    }

    public void supervisor(UUID teamId, UUID employeeId) {
        jdbc.update("insert into team_supervisors (team_id, employee_id) values (?, ?)", teamId, employeeId);
    }

    public UUID project(String code, String status) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into projects (id, code, name, status) values (?, ?, ?, ?)", id, code, "Project " + code,
                status);
        return id;
    }

    public UUID jobSite(UUID projectId, String name, boolean active) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_sites (id, project_id, name, address_line, city, active)
                values (?, ?, ?, 'Georg-Schumann-Straße 118', 'Leipzig', ?)""", id, projectId, name, active);
        return id;
    }

    public UUID assignment(UUID employeeId, UUID projectId, UUID jobSiteId, LocalDate from, LocalDate to) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into employee_assignments (id, employee_id, project_id, job_site_id, valid_from, valid_to)
                values (?, ?, ?, ?, ?, ?)""", id, employeeId, projectId, jobSiteId, from, to);
        return id;
    }

    /** A schedule with the given minutes Monday..Sunday (0 = no row). */
    public UUID schedule(String name, int... minutesMondayFirst) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into work_schedules (id, name) values (?, ?)", id, name);
        for (int i = 0; i < minutesMondayFirst.length; i++) {
            if (minutesMondayFirst[i] > 0) {
                jdbc.update("insert into work_schedule_days (work_schedule_id, day_of_week, target_minutes) values (?, ?, ?)",
                        id, i + 1, minutesMondayFirst[i]);
            }
        }
        return id;
    }

    private String hash() {
        if (passwordHash == null) {
            passwordHash = passwordEncoder.encode(PASSWORD);
        }
        return passwordHash;
    }
}
