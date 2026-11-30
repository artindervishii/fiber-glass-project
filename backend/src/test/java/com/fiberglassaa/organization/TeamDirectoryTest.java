package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class TeamDirectoryTest {

    @Autowired
    TeamDirectory teams;

    @Autowired
    TestData data;

    @Test
    void supervisorSeesMembersOfActiveTeamsOnly() {
        UUID supervisor = data.employee(TestData.unique("SUP-1"));
        UUID member = data.employee(TestData.unique("EMP-1"));
        UUID formerTeamMember = data.employee(TestData.unique("EMP-2"));
        UUID outsider = data.employee(TestData.unique("EMP-3"));
        UUID team = data.team(TestData.unique("North crew"), true);
        String inactiveName = TestData.unique("Old crew");
        UUID inactiveTeam = data.team(inactiveName, false);
        data.supervisor(team, supervisor);
        data.supervisor(inactiveTeam, supervisor);
        data.member(team, member);
        data.member(inactiveTeam, formerTeamMember);

        assertThat(teams.employeesSupervisedBy(supervisor)).containsExactly(member);
        assertThat(teams.supervises(supervisor, member)).isTrue();
        assertThat(teams.supervises(supervisor, formerTeamMember)).isFalse();
        assertThat(teams.supervises(supervisor, outsider)).isFalse();
        assertThat(teams.employeesSupervisedBy(member)).isEmpty();
        assertThat(teams.teamsSupervisedBy(supervisor)).hasSize(2);
        assertThat(teams.refs(List.of(team, inactiveTeam, UUID.randomUUID())))
                .as("active and inactive teams by ID, unknown IDs left out")
                .containsOnlyKeys(team, inactiveTeam)
                .hasEntrySatisfying(inactiveTeam, ref -> assertThat(ref.name()).isEqualTo(inactiveName));
        assertThat(teams.refs(List.of())).isEmpty();
    }

    @Test
    void teamMatesAndSupervisorsOfAnEmployee() {
        UUID supervisor = data.employee(TestData.unique("SUP-2"));
        UUID workingSupervisor = data.employee(TestData.unique("SUP-3"));
        UUID arben = data.employee(TestData.unique("EMP-4"));
        UUID dardan = data.employee(TestData.unique("EMP-5"));
        UUID otherCrew = data.employee(TestData.unique("EMP-6"));
        UUID crew4 = data.team(TestData.unique("Crew 4"), true);
        UUID crew5 = data.team(TestData.unique("Crew 5"), true);
        data.member(crew4, arben);
        data.member(crew4, dardan);
        data.member(crew4, workingSupervisor);
        data.member(crew5, otherCrew);
        data.supervisor(crew4, supervisor);
        data.supervisor(crew4, workingSupervisor);

        assertThat(teams.teamMatesOf(arben)).containsExactlyInAnyOrder(dardan, workingSupervisor);
        assertThat(teams.supervisorsOf(arben)).containsExactlyInAnyOrder(supervisor, workingSupervisor);
        // A supervisor who is also a member is not their own supervisor.
        assertThat(teams.supervisorsOf(workingSupervisor)).containsExactly(supervisor);
        assertThat(teams.teamOf(arben).orElseThrow().id()).isEqualTo(crew4);
        assertThat(teams.teamOf(supervisor)).isEmpty();
        assertThat(teams.teamsOf(List.of(arben, otherCrew, supervisor))).containsOnlyKeys(arben, otherCrew);
        assertThat(teams.membersOf(List.of(crew4))).containsExactlyInAnyOrder(arben, dardan, workingSupervisor);
    }
}
