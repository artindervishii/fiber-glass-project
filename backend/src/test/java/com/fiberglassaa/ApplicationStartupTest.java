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

    @Test
    void migrationsSeedRolesPermissionsAndDefaults() {
        assertThat(jdbc.queryForList("select code from roles", String.class))
                .containsExactlyInAnyOrder("ADMIN", "EMPLOYEE", "HR_MANAGER", "PAYROLL", "SUPERVISOR", "SUPER_ADMIN");
        assertThat(jdbc.queryForObject("select daily_limit_minutes from company_settings where id = 1", Integer.class))
                .isEqualTo(600);
        assertThat(jdbc.queryForObject(
                "select sum(target_minutes) from work_schedule_days d join work_schedules s on s.id = d.work_schedule_id",
                Integer.class)).isEqualTo(2400);
        assertThat(jdbc.queryForObject(
                "select count(*) from public_holidays where region = 'DE-SN' and extract(year from holiday_date) = 2026",
                Integer.class)).isEqualTo(11);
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
