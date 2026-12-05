package com.fiberglassaa.devseed;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Development data for qualifications and safety briefings (phase 4): the example qualification types, records for
 * the test crew (one expiring soon and one expired for FG-2041) and one published yearly briefing with two questions,
 * published three days before the first run, which FG-2041 confirmed a day later. Dates are relative to the first
 * run; fixed IDs keep it idempotent.
 */
final class ComplianceSeed {

    /** The people the seed refers to (employee and user IDs from {@link DevSeeder}). */
    record People(UUID hrUser, UUID hrEmployee, UUID supervisor, UUID arben, UUID dardan, UUID lena,
                  UUID reservedAdminEmployee) {
    }

    private static final ZoneId COMPANY_ZONE = ZoneId.of("Europe/Berlin");

    static final UUID FIRST_AID = id("0193a0de-0000-7000-8000-000000000701");
    static final UUID ROAD_WORKS = id("0193a0de-0000-7000-8000-000000000702");
    static final UUID SPLICING = id("0193a0de-0000-7000-8000-000000000703");
    static final UUID LICENCE_C1E = id("0193a0de-0000-7000-8000-000000000704");
    static final UUID HEIGHTS = id("0193a0de-0000-7000-8000-000000000705");
    static final UUID EXCAVATOR = id("0193a0de-0000-7000-8000-000000000706");
    static final UUID ANNUAL_BRIEFING = id("0193a0de-0000-7000-8000-000000000801");

    private static final UUID QUESTION_1 = id("0193a0de-0000-7000-8000-000000000811");
    private static final UUID Q1_RIGHT = id("0193a0de-0000-7000-8000-000000000812");
    private static final UUID Q1_WRONG = id("0193a0de-0000-7000-8000-000000000813");
    private static final UUID Q1_WRONG_2 = id("0193a0de-0000-7000-8000-000000000814");
    private static final UUID QUESTION_2 = id("0193a0de-0000-7000-8000-000000000821");
    private static final UUID Q2_WRONG = id("0193a0de-0000-7000-8000-000000000822");
    private static final UUID Q2_RIGHT = id("0193a0de-0000-7000-8000-000000000823");

    private final JdbcTemplate jdbc;
    private final Clock clock;

    ComplianceSeed(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    void seed(People people) {
        LocalDate today = LocalDate.now(clock.withZone(COMPANY_ZONE));
        Instant now = clock.instant();
        seedTypes(now);
        seedQualifications(people, today, now);
        seedBriefing(people, today, now);
    }

    private void seedTypes(Instant now) {
        type(FIRST_AID, "First aider", "Betrieblicher Ersthelfer (DGUV Grundsatz 304-001)", 24, 30, now);
        type(ROAD_WORKS, "Road works safety RSA/MVAS", "Sicherung von Arbeitsstellen an Straßen (RSA 21 / MVAS)", 60,
                60, now);
        type(SPLICING, "Fusion splicing", "Fibre fusion splicing training", null, 30, now);
        type(LICENCE_C1E, "Driving licence C1E", "Licence class C1E for trucks with trailer", null, 60, now);
        type(HEIGHTS, "Working at heights", "Fall protection and PPE against falls (DGUV Regel 112-198)", 12, 30, now);
        type(EXCAVATOR, "Excavator operator", "Mini excavator operator (DGUV Grundsatz 308-001)", null, 30, now);
    }

    private void type(UUID id, String name, String description, Integer validityMonths, int reminderDays,
                      Instant now) {
        jdbc.update("""
                insert into qualification_types (id, name, description, default_validity_months, reminder_days,
                                                 created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?) on conflict do nothing""",
                id, name, description, validityMonths, reminderDays, ts(now), ts(now));
    }

    private void seedQualifications(People people, LocalDate today, Instant now) {
        // FG-2041 Arben: first aid expiring soon, working at heights expired, road works valid, splicing for good.
        record(901, people.arben(), FIRST_AID, today.minusMonths(23).minusDays(10), today.plusDays(20), "EH-2024-1187",
                "DRK Kreisverband Leipzig", people, now);
        record(902, people.arben(), HEIGHTS, today.minusMonths(12).minusDays(15), today.minusDays(15), "AH-0415",
                "BG BAU Schulungszentrum", people, now);
        record(903, people.arben(), ROAD_WORKS, LocalDate.of(2023, 4, 18), LocalDate.of(2028, 4, 18), "MVAS-23-552",
                "TÜV Rheinland Akademie", people, now);
        record(904, people.arben(), SPLICING, LocalDate.of(2024, 6, 3), null, null, "Fujikura Academy", people, now);
        // FG-2042 Dardan: splicing, valid first aid, licence expiring within its 60-day lead time.
        record(905, people.dardan(), SPLICING, LocalDate.of(2022, 9, 12), null, null, "Fujikura Academy", people, now);
        record(906, people.dardan(), FIRST_AID, today.minusMonths(6), today.plusMonths(18), "EH-2026-0412",
                "Johanniter Leipzig", people, now);
        record(907, people.dardan(), LICENCE_C1E, LocalDate.of(2021, 5, 20), today.plusDays(45), null,
                "Fahrerlaubnisbehörde Leipzig", people, now);
        // FG-2043 Lena: excavator for good, road works expired.
        record(908, people.lena(), EXCAVATOR, LocalDate.of(2023, 3, 1), null, "BM-2023-118", "DEKRA Akademie", people,
                now);
        record(909, people.lena(), ROAD_WORKS, today.minusYears(5).minusDays(40), today.minusDays(40), "MVAS-21-097",
                "TÜV Rheinland Akademie", people, now);
        // FG-1001 Markus: valid first aid and road works.
        record(910, people.supervisor(), FIRST_AID, today.minusMonths(3), today.plusMonths(21), "EH-2026-0029",
                "DRK Kreisverband Leipzig", people, now);
        record(911, people.supervisor(), ROAD_WORKS, LocalDate.of(2025, 2, 10), LocalDate.of(2030, 2, 10),
                "MVAS-25-310", "TÜV Rheinland Akademie", people, now);
    }

    private void record(int suffix, UUID employeeId, UUID typeId, LocalDate issuedOn, LocalDate expiresOn,
                        String certificateNumber, String issuer, People people, Instant now) {
        jdbc.update("""
                insert into qualifications (id, employee_id, type_id, issued_on, expires_on, certificate_number, issuer,
                                            created_by_user_id, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing""",
                id("0193a0de-0000-7000-8000-000000000" + suffix), employeeId, typeId, issuedOn, expiresOn,
                certificateNumber, issuer, people.hrUser(), ts(now), ts(now));
    }

    private void seedBriefing(People people, LocalDate today, Instant now) {
        Instant published = now.minus(3, ChronoUnit.DAYS);
        String questions = """
                [{"id":"%s","text":"A cable duct is damaged during excavation. What do you do first?",
                  "options":[{"id":"%s","text":"Stop work, secure the area and tell the site supervisor"},
                             {"id":"%s","text":"Carry on carefully and report it at the end of the day"},
                             {"id":"%s","text":"Repair it with tape"}],
                  "correctOptionId":"%s"},
                 {"id":"%s","text":"Whom do you ask when something in this briefing is unclear?",
                  "options":[{"id":"%s","text":"Nobody, it is only a formality"},
                             {"id":"%s","text":"The contact person named in the briefing"}],
                  "correctOptionId":"%s"}]""".formatted(QUESTION_1, Q1_RIGHT, Q1_WRONG, Q1_WRONG_2, Q1_RIGHT,
                QUESTION_2, Q2_WRONG, Q2_RIGHT, Q2_RIGHT);
        String content = """
                This briefing covers the safety rules on our FTTH sites for 2026. Read it completely and confirm it \
                in the app.

                Before work starts
                - Check the traffic safety plan (RSA/MVAS) and set up the signs before opening the trench.
                - Wear your PPE: safety boots, high-visibility vest, helmet near excavators, gloves for cable work.
                - Ask for the utility plans before digging and dig by hand within 50 cm of marked lines.

                Splicing and fibre
                - Fibre splinters go into the marked container, never onto the floor or into pockets.
                - Never look into a fibre end or connector; it may carry invisible laser light.

                Incidents
                - Stop work at once when a gas, power or water line is damaged, secure the area and call the site \
                supervisor.
                - Every accident, also a small cut, goes into the first-aid book (Verbandbuch).

                Questions about this briefing go to the contact person below.""";
        jdbc.update("""
                insert into briefings (id, status, title, content, content_updated_at, contact_employee_id,
                                       contact_phone, audience_type, due_on, repeat_every_months, questions,
                                       published_at, created_by_user_id, created_by_employee_id, created_at,
                                       updated_at)
                values (?, 'PUBLISHED', 'Annual safety instruction 2026', ?, ?, ?, '+49 151 5550104', 'ALL', ?, 12,
                        cast(? as jsonb), ?, ?, ?, ?, ?)
                on conflict do nothing""",
                ANNUAL_BRIEFING, content, ts(published), people.supervisor(), today.plusDays(10), questions,
                ts(published), people.hrUser(), people.hrEmployee(), ts(published), ts(published));
        // Every active employee except the account reserved for the user.
        jdbc.update("""
                insert into briefing_recipients (briefing_id, employee_id, added_at)
                select ?, e.id, ? from employees e where e.active and e.id <> ?
                on conflict do nothing""", ANNUAL_BRIEFING, ts(now), people.reservedAdminEmployee());
        jdbc.update("""
                update briefing_recipients set confirmed_at = ?, attempts = 1
                where briefing_id = ? and employee_id = ? and confirmed_at is null""",
                ts(published.plus(1, ChronoUnit.DAYS)), ANNUAL_BRIEFING, people.arben());
        // Databases seeded before this fix had the confirmation before the publication.
        jdbc.update("""
                update briefing_recipients r set confirmed_at = least(b.published_at + interval '1 hour', ?)
                from briefings b
                where b.id = r.briefing_id and r.briefing_id = ? and r.employee_id = ?
                  and r.confirmed_at < b.published_at""", ts(now), ANNUAL_BRIEFING, people.arben());
    }

    private static Timestamp ts(Instant instant) {
        return Timestamp.from(instant);
    }

    private static UUID id(String value) {
        return UUID.fromString(value);
    }
}
