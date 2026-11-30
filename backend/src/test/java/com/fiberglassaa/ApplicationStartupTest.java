package com.fiberglassaa;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.common.api.JobSiteRef;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class ApplicationStartupTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    JsonMapper jsonMapper;

    // The test database is shared by every test class, and some add their own roles, schedules or
    // holidays. These checks only look at the rows the migrations seed.

    @Test
    void migrationsSeedTheSystemRoles() {
        assertThat(jdbc.queryForList("select code from roles where system", String.class))
                .containsExactlyInAnyOrder("ADMIN", "EMPLOYEE", "HR_MANAGER", "PAYROLL", "SUPERVISOR", "SUPER_ADMIN");
        assertThat(jdbc.queryForObject("""
                select count(*) from role_permissions rp join roles r on r.id = rp.role_id
                where r.code = 'SUPER_ADMIN'""", Integer.class))
                .isEqualTo(jdbc.queryForObject("select count(*) from permissions", Integer.class));
    }

    @Test
    void migrationsSeedTheDefaultScheduleAndPolicy() {
        UUID defaultSchedule = TestData.DEFAULT_SCHEDULE;
        assertThat(jdbc.queryForList(
                "select day_of_week, target_minutes from work_schedule_days where work_schedule_id = ? order by day_of_week",
                defaultSchedule))
                .extracting(row -> row.get("day_of_week") + ":" + row.get("target_minutes"))
                .containsExactly("1:480", "2:480", "3:480", "4:480", "5:480");
        assertThat(jdbc.queryForObject("select default_work_schedule_id from company_settings where id = 1", UUID.class))
                .isEqualTo(defaultSchedule);
        assertThat(jdbc.queryForObject("select daily_limit_minutes from company_settings where id = 1", Integer.class))
                .isEqualTo(600);
    }

    @Test
    void migrationsSeedSaxonHolidays() {
        assertThat(jdbc.queryForList("""
                select holiday_date::text || ' ' || name from public_holidays
                where region = 'DE-SN' and extract(year from holiday_date) = 2026""", String.class))
                .contains("2026-01-01 Neujahr", "2026-04-03 Karfreitag", "2026-04-06 Ostermontag",
                        "2026-05-01 Tag der Arbeit", "2026-05-14 Christi Himmelfahrt", "2026-05-25 Pfingstmontag",
                        "2026-10-03 Tag der Deutschen Einheit", "2026-10-31 Reformationstag",
                        "2026-11-18 Buß- und Bettag", "2026-12-25 1. Weihnachtstag", "2026-12-26 2. Weihnachtstag");
    }

    @Test
    void medicalDocumentsAreOnlyGrantedToHrAndSuperAdmin() {
        assertThat(jdbc.queryForList("""
                select r.code from roles r
                join role_permissions rp on rp.role_id = r.id
                join permissions p on p.id = rp.permission_id
                where p.code = 'documents.medical.read.all' order by r.code""", String.class))
                .containsExactly("HR_MANAGER", "SUPER_ADMIN");
    }

    @Test
    void jsonUsesIsoInstantsAndDatesAndOmitsAbsentValues() {
        UUID id = UUID.fromString("0193a000-0000-7000-8000-0000000000aa");
        assertThat(jsonMapper.writeValueAsString(Instant.parse("2026-11-29T07:12:00Z")))
                .isEqualTo("\"2026-11-29T07:12:00Z\"");
        assertThat(jsonMapper.writeValueAsString(LocalDate.of(2026, 11, 29))).isEqualTo("\"2026-11-29\"");
        assertThat(jsonMapper.writeValueAsString(new JobSiteRef(id, "Lot 3", null)))
                .isEqualTo("{\"id\":\"" + id + "\",\"name\":\"Lot 3\"}");
    }

    @Test
    void healthIsPublic() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }
}
