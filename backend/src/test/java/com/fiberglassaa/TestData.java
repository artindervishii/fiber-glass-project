package com.fiberglassaa;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.jdbc.core.JdbcTemplate;

/** Inserts rows directly for integration tests. Use inside @Transactional tests so they roll back. */
@TestComponent
public class TestData {

    public static final UUID DEFAULT_SCHEDULE = UUID.fromString("0193a000-0000-7000-8000-000000000001");

    private final JdbcTemplate jdbc;

    public TestData(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public UUID employee(String number) {
        return employee(number, DEFAULT_SCHEDULE, "DE-SN", true);
    }

    public UUID employee(String number, UUID scheduleId, String region, boolean active) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into employees (id, employee_number, first_name, last_name, time_zone, holiday_region,
                                       work_schedule_id, active)
                values (?, ?, 'Test', ?, 'Europe/Berlin', ?, ?, ?)""", id, number, number, region, scheduleId, active);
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
}
