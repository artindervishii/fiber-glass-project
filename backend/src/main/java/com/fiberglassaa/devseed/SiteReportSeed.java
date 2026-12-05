package com.fiberglassaa.devseed;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Development data for daily site reports (phase 4): two submitted reports and one draft on the FTTH Leipzig-Gohlis
 * lots, written by FG-1001 (Markus), with quantities. Dates are relative to the first run; a job site and day that
 * already has a report is left alone. The crew comes from attendance, so it is empty until someone clocks in there.
 */
final class SiteReportSeed {

    /** The job sites and author the seed refers to (IDs from {@link DevSeeder}). */
    record Sites(UUID author, UUID project, UUID lot3, UUID lot4) {
    }

    private record Quantity(String activity, String quantity, String unit) {
    }

    private static final ZoneId COMPANY_ZONE = ZoneId.of("Europe/Berlin");

    static final UUID LOT_3_TWO_DAYS_AGO = UUID.fromString("0193a0de-0000-7000-8000-000000000a01");
    static final UUID LOT_4_YESTERDAY = UUID.fromString("0193a0de-0000-7000-8000-000000000a02");
    static final UUID LOT_3_TODAY = UUID.fromString("0193a0de-0000-7000-8000-000000000a03");

    private final JdbcTemplate jdbc;
    private final Clock clock;

    SiteReportSeed(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    void seed(Sites sites) {
        LocalDate today = LocalDate.now(clock.withZone(COMPANY_ZONE));
        submitted(LOT_3_TWO_DAYS_AGO, sites, sites.lot3(), today.minusDays(2), "CLOUDY", 7, """
                        Trench along Georg-Schumann-Straße 112–124 dug and secured, ducts laid and covered.
                        - Six house connections spliced (no. 112, 114, 116, 118, 120, 122).
                        - Traffic signs checked in the morning and evening.""",
                "Unmarked gas line at no. 120: digging stopped for two hours until the network operator had "
                        + "marked it.", null,
                List.of(new Quantity("Trench dug", "85.50", "METER"), new Quantity("Ducts laid", "170.00", "METER"),
                        new Quantity("House connections spliced", "6.00", "PIECE")));
        submitted(LOT_4_YESTERDAY, sites, sites.lot4(), today.minusDays(1), "RAIN", 5, """
                        Trench along Lindenthaler Straße 55–61 dug; pavement over yesterday's trench restored.""",
                null, "Small cut while cutting a duct; treated on site and entered in the first-aid book.",
                List.of(new Quantity("Trench dug", "60.00", "METER"),
                        new Quantity("Surface restored", "24.00", "SQUARE_METER")));
        int created = jdbc.update("""
                insert into site_reports (id, job_site_id, project_id, report_date, status, author_employee_id,
                                          work_performed, created_at, updated_at)
                values (?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?) on conflict do nothing""",
                LOT_3_TODAY, sites.lot3(), sites.project(), today, sites.author(),
                "Trench along Georg-Schumann-Straße 126–132 started.", at(today, 7, 30), at(today, 7, 30));
        if (created == 1) {
            quantities(LOT_3_TODAY, List.of(new Quantity("Trench dug", "40.00", "METER")));
        }
    }

    private void submitted(UUID id, Sites sites, UUID jobSite, LocalDate date, String weather, int temperature,
                           String work, String obstructions, String incidents, List<Quantity> quantities) {
        int created = jdbc.update("""
                insert into site_reports (id, job_site_id, project_id, report_date, status, author_employee_id,
                                          weather_condition, temperature_c, work_performed, obstructions, incidents,
                                          submitted_at, submitted_by_employee_id, created_at, updated_at)
                values (?, ?, ?, ?, 'SUBMITTED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing""",
                id, jobSite, sites.project(), date, sites.author(), weather, temperature, work, obstructions,
                incidents, at(date, 16, 30), sites.author(), at(date, 7, 15), at(date, 16, 30));
        if (created == 1) {
            quantities(id, quantities);
        }
    }

    private void quantities(UUID reportId, List<Quantity> quantities) {
        for (int position = 0; position < quantities.size(); position++) {
            Quantity quantity = quantities.get(position);
            jdbc.update("""
                    insert into site_report_quantities (report_id, position, activity, quantity, unit)
                    values (?, ?, ?, ?, ?) on conflict do nothing""",
                    reportId, position, quantity.activity(), new BigDecimal(quantity.quantity()), quantity.unit());
        }
    }

    private static Timestamp at(LocalDate date, int hour, int minute) {
        return Timestamp.from(date.atTime(LocalTime.of(hour, minute)).atZone(COMPANY_ZONE).toInstant());
    }
}
