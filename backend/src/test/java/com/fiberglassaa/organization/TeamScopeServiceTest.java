package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.IntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class TeamScopeServiceTest {

    private static final String DEFAULT_SCHEDULE = "0193a000-0000-7000-8000-000000000001";

    @Autowired
    TeamScopeService teamScope;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void supervisorSeesMembersOfActiveTeamsOnly() {
        UUID supervisor = employee("SUP-1");
        UUID member = employee("EMP-1");
        UUID formerTeamMember = employee("EMP-2");
        UUID outsider = employee("EMP-3");
        UUID team = team("North crew", true);
        UUID inactiveTeam = team("Old crew", false);
        jdbc.update("insert into team_supervisors (team_id, employee_id) values (?, ?), (?, ?)",
                team, supervisor, inactiveTeam, supervisor);
        jdbc.update("insert into team_members (team_id, employee_id) values (?, ?), (?, ?)",
                team, member, inactiveTeam, formerTeamMember);

        assertThat(teamScope.employeesSupervisedBy(supervisor)).containsExactly(member);
        assertThat(teamScope.supervises(supervisor, member)).isTrue();
        assertThat(teamScope.supervises(supervisor, formerTeamMember)).isFalse();
        assertThat(teamScope.supervises(supervisor, outsider)).isFalse();
        assertThat(teamScope.employeesSupervisedBy(member)).isEmpty();
    }

    private UUID employee(String number) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into employees (id, employee_number, first_name, last_name, time_zone, holiday_region, work_schedule_id)
                values (?, ?, 'Test', ?, 'Europe/Berlin', 'DE-SN', ?::uuid)""", id, number, number, DEFAULT_SCHEDULE);
        return id;
    }

    private UUID team(String name, boolean active) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into teams (id, name, active) values (?, ?, ?)", id, name, active);
        return id;
    }
}
