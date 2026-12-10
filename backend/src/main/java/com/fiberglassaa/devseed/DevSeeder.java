package com.fiberglassaa.devseed;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Development data: test accounts (listed in the README, "Dev accounts"), one crew, two projects with
 * Leipzig job sites from the design, and assignments, plus example qualifications and a safety briefing
 * ({@link ComplianceSeed}) and daily site reports ({@link SiteReportSeed}). Only in the {@code dev} profile,
 * idempotent (fixed IDs, inserts skip existing rows). The 40 h schedule and DE-SN holidays come from migrations.
 */
@Component
@Profile("dev")
@ConditionalOnProperty(name = "app.dev-seed.enabled", havingValue = "true")
public class DevSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevSeeder.class);

    /** Development-only password of every seeded account. */
    static final String DEV_PASSWORD = "fiberglass-dev";
    private static final UUID DEFAULT_SCHEDULE = UUID.fromString("0193a000-0000-7000-8000-000000000001");
    /** An example schedule with start and end times (clock-in/out reminders); assigned to nobody. */
    private static final UUID EARLY_SHIFT_SCHEDULE = UUID.fromString("0193a0de-0000-7000-8000-000000000601");
    private static final LocalDate ASSIGNED_FROM = LocalDate.of(2026, 11, 1);

    private record Account(String suffix, String number, String first, String last, String email, String jobTitle,
                           String phone, List<String> roles) {

        UUID userId() {
            return UUID.fromString("0193a0de-0000-7000-8000-0000000001" + suffix);
        }

        UUID employeeId() {
            return UUID.fromString("0193a0de-0000-7000-8000-0000000002" + suffix);
        }
    }

    private static final Account ADMIN = new Account("01", "FG-0001", "Clara", "Neumann",
            "admin@fiberglass-aa.test", "Office administrator", "+49 341 5550101", List.of("SUPER_ADMIN", "EMPLOYEE"));
    private static final Account HR = new Account("02", "FG-0002", "Sabine", "Hoffmann",
            "hr@fiberglass-aa.test", "HR manager", "+49 341 5550102", List.of("HR_MANAGER", "EMPLOYEE"));
    private static final Account PAYROLL = new Account("03", "FG-0003", "Petra", "Lange",
            "payroll@fiberglass-aa.test", "Payroll accountant", "+49 341 5550103", List.of("PAYROLL", "EMPLOYEE"));
    private static final Account SUPERVISOR = new Account("04", "FG-1001", "Markus", "Vogel",
            "markus.vogel@fiberglass-aa.test", "Site Supervisor", "+49 151 5550104", List.of("SUPERVISOR", "EMPLOYEE"));
    private static final Account ARBEN = new Account("05", "FG-2041", "Arben", "Krasniqi",
            "arben.krasniqi@fiberglass-aa.test", "Fiber Optic Technician", "+49 151 5550105", List.of("EMPLOYEE"));
    private static final Account DARDAN = new Account("06", "FG-2042", "Dardan", "Berisha",
            "dardan.berisha@fiberglass-aa.test", "Fibre Splicer", "+49 151 5550106", List.of("EMPLOYEE"));
    private static final Account LENA = new Account("07", "FG-2043", "Lena", "Schulz",
            "lena.schulz@fiberglass-aa.test", "Civil Works Technician", "+49 151 5550107", List.of("EMPLOYEE"));
    private static final List<Account> ACCOUNTS = List.of(ADMIN, HR, PAYROLL, SUPERVISOR, ARBEN, DARDAN, LENA);

    private static final UUID CREW_4 = UUID.fromString("0193a0de-0000-7000-8000-000000000301");
    private static final UUID FTTH_PROJECT = UUID.fromString("0193a0de-0000-7000-8000-000000000401");
    private static final UUID DEPOT_PROJECT = UUID.fromString("0193a0de-0000-7000-8000-000000000402");
    private static final UUID LOT_3 = UUID.fromString("0193a0de-0000-7000-8000-000000000501");
    private static final UUID LOT_4 = UUID.fromString("0193a0de-0000-7000-8000-000000000502");
    private static final UUID DEPOT = UUID.fromString("0193a0de-0000-7000-8000-000000000503");

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public DevSeeder(JdbcTemplate jdbc, PasswordEncoder passwordEncoder, Clock clock) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String hash = passwordEncoder.encode(DEV_PASSWORD);
        ACCOUNTS.forEach(account -> seedAccount(account, hash));
        seedOrganisation();
        new ComplianceSeed(jdbc, clock).seed(new ComplianceSeed.People(HR.userId(), HR.employeeId(),
                SUPERVISOR.employeeId(), ARBEN.employeeId(), DARDAN.employeeId(), LENA.employeeId(),
                ADMIN.employeeId()));
        new SiteReportSeed(jdbc, clock).seed(new SiteReportSeed.Sites(SUPERVISOR.employeeId(), FTTH_PROJECT, LOT_3,
                LOT_4));
        log.info("Dev seed applied ({} accounts; see README \"Dev accounts\")", ACCOUNTS.size());
    }

    private void seedAccount(Account account, String hash) {
        jdbc.update("""
                insert into users (id, email, password_hash, status) values (?, ?, ?, 'ACTIVE')
                on conflict do nothing""", account.userId(), account.email(), hash);
        jdbc.update("""
                insert into employees (id, user_id, employee_number, first_name, last_name, email, phone, job_title,
                                       time_zone, holiday_region, work_schedule_id, hired_on)
                values (?, ?, ?, ?, ?, ?, ?, ?, 'Europe/Berlin', 'DE-SN', ?, '2024-03-01')
                on conflict do nothing""", account.employeeId(), account.userId(), account.number(), account.first(),
                account.last(), account.email(), account.phone(), account.jobTitle(), DEFAULT_SCHEDULE);
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'en') on conflict do nothing",
                account.userId());
        for (String role : account.roles()) {
            jdbc.update("""
                    insert into user_roles (user_id, role_id) select ?, id from roles where code = ?
                    on conflict do nothing""", account.userId(), role);
        }
    }

    private void seedOrganisation() {
        jdbc.update("insert into work_schedules (id, name, description) values (?, ?, ?) on conflict do nothing",
                EARLY_SHIFT_SCHEDULE, "Early shift 07:00–15:30 (Mon–Fri)",
                "Example with start and end times: workers on it get clock-in and clock-out reminders");
        jdbc.update("""
                insert into work_schedule_days (work_schedule_id, day_of_week, target_minutes, start_time, end_time)
                select s.id, d, 480, time '07:00', time '15:30'
                from work_schedules s cross join generate_series(1, 5) as d
                where s.id = ?
                on conflict do nothing""", EARLY_SHIFT_SCHEDULE);
        jdbc.update("insert into teams (id, name, description) values (?, 'Crew 4 · Underground North', ?) on conflict do nothing",
                CREW_4, "FTTH civil works and splicing, Leipzig north");
        for (Account member : List.of(ARBEN, DARDAN, LENA)) {
            jdbc.update("insert into team_members (team_id, employee_id) values (?, ?) on conflict do nothing",
                    CREW_4, member.employeeId());
        }
        jdbc.update("insert into team_supervisors (team_id, employee_id) values (?, ?) on conflict do nothing",
                CREW_4, SUPERVISOR.employeeId());

        jdbc.update("""
                insert into projects (id, code, name, client_name, status, starts_on)
                values (?, 'FTTH-LE-GOH', 'FTTH Leipzig-Gohlis', 'Stadtwerke Leipzig', 'ACTIVE', '2026-09-01')
                on conflict do nothing""", FTTH_PROJECT);
        jdbc.update("""
                insert into projects (id, code, name, status) values (?, 'DEPOT-LE', 'Depot and training', 'ACTIVE')
                on conflict do nothing""", DEPOT_PROJECT);
        jobSite(LOT_3, FTTH_PROJECT, "FTTH Leipzig-Gohlis · Lot 3", null, "Georg-Schumann-Straße 118", "04155",
                51.3610, 12.3640);
        jobSite(LOT_4, FTTH_PROJECT, "FTTH Leipzig-Gohlis · Lot 4", null, "Lindenthaler Straße 61", "04155",
                51.3655, 12.3560);
        jobSite(DEPOT, DEPOT_PROJECT, "Depot · Torgauer Straße 231", "yard work and training",
                "Torgauer Straße 231", "04347", 51.3583, 12.4302);

        for (Account worker : List.of(ARBEN, DARDAN, LENA)) {
            assignment(worker, 1, FTTH_PROJECT, LOT_3);
            assignment(worker, 2, FTTH_PROJECT, null);
            assignment(worker, 3, DEPOT_PROJECT, null);
        }
        assignment(SUPERVISOR, 2, FTTH_PROJECT, null);
        assignment(SUPERVISOR, 3, DEPOT_PROJECT, null);
    }

    private void jobSite(UUID id, UUID projectId, String name, String description, String street, String postalCode,
                         double latitude, double longitude) {
        jdbc.update("""
                insert into job_sites (id, project_id, name, description, address_line, postal_code, city, country_code,
                                       latitude, longitude)
                values (?, ?, ?, ?, ?, ?, 'Leipzig', 'DE', ?, ?) on conflict do nothing""",
                id, projectId, name, description, street, postalCode, latitude, longitude);
    }

    private void assignment(Account employee, int index, UUID projectId, UUID jobSiteId) {
        UUID id = UUID.fromString("0193a0de-0000-7000-8000-0000000006" + employee.suffix().charAt(1) + index);
        jdbc.update("""
                insert into employee_assignments (id, employee_id, project_id, job_site_id, valid_from)
                values (?, ?, ?, ?, ?) on conflict do nothing""",
                id, employee.employeeId(), projectId, jobSiteId, ASSIGNED_FROM);
    }
}
