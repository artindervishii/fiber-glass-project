package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class AssignmentDirectoryTest {

    private static final LocalDate MONDAY = LocalDate.of(2026, 11, 23);
    private static final LocalDate FRIDAY = LocalDate.of(2026, 11, 27);

    @Autowired
    AssignmentDirectory assignments;

    @Autowired
    TestData data;

    @Test
    void explicitSiteAssignmentIsValidOnlyInsideItsDateRange() {
        UUID employee = data.employee(TestData.unique("ASG-1"));
        UUID project = data.project(TestData.unique("P-ASG-1"), "ACTIVE");
        UUID lot3 = data.jobSite(project, "Lot 3", true);
        UUID lot4 = data.jobSite(project, "Lot 4", true);
        data.assignment(employee, project, lot3, MONDAY, FRIDAY);

        assertThat(assignments.isAssigned(employee, lot3, MONDAY)).isTrue();
        assertThat(assignments.isAssigned(employee, lot3, FRIDAY)).isTrue();
        assertThat(assignments.isAssigned(employee, lot3, FRIDAY.plusDays(1))).isFalse();
        assertThat(assignments.isAssigned(employee, lot3, MONDAY.minusDays(1))).isFalse();
        assertThat(assignments.isAssigned(employee, lot4, MONDAY)).isFalse();
    }

    @Test
    void projectWideAssignmentCoversEveryActiveSiteOfTheProject() {
        UUID employee = data.employee(TestData.unique("ASG-2"));
        UUID project = data.project(TestData.unique("P-ASG-2"), "ACTIVE");
        UUID open = data.jobSite(project, "Open site", true);
        UUID closed = data.jobSite(project, "Closed site", false);
        UUID otherProjectSite = data.jobSite(data.project(TestData.unique("P-ASG-3"), "ACTIVE"), "Elsewhere", true);
        data.assignment(employee, project, null, MONDAY, null);

        assertThat(assignments.isAssigned(employee, open, FRIDAY.plusYears(1))).isTrue();
        assertThat(assignments.isAssigned(employee, closed, FRIDAY)).isFalse();
        assertThat(assignments.isAssigned(employee, otherProjectSite, FRIDAY)).isFalse();
    }

    @Test
    void completedProjectsNoLongerCount() {
        UUID employee = data.employee(TestData.unique("ASG-3"));
        UUID project = data.project(TestData.unique("P-ASG-4"), "COMPLETED");
        UUID site = data.jobSite(project, "Done", true);
        data.assignment(employee, project, site, MONDAY, null);

        assertThat(assignments.isAssigned(employee, site, FRIDAY)).isFalse();
        assertThat(assignments.assignedJobSites(employee, FRIDAY)).isEmpty();
    }

    @Test
    void assignedJobSitesListExplicitAssignmentsFirst() {
        UUID employee = data.employee(TestData.unique("ASG-4"));
        UUID project = data.project(TestData.unique("P-ASG-5"), "ACTIVE");
        UUID lot3 = data.jobSite(project, "Lot 3", true);
        UUID depot = data.jobSite(project, "A depot", true);
        data.assignment(employee, project, null, MONDAY, null);
        data.assignment(employee, project, lot3, FRIDAY, FRIDAY);

        List<AssignedJobSite> friday = assignments.assignedJobSites(employee, FRIDAY);
        assertThat(friday).extracting(AssignedJobSite::id).containsExactly(lot3, depot);
        assertThat(friday).extracting(AssignedJobSite::assignedToday).containsExactly(true, false);
        assertThat(friday.getFirst().projectName()).startsWith("Project P-ASG-5-");

        List<AssignedJobSite> monday = assignments.assignedJobSites(employee, MONDAY);
        assertThat(monday).extracting(AssignedJobSite::assignedToday).containsOnly(false);
        assertThat(assignments.jobSiteRefs(List.of(lot3, depot))).containsOnlyKeys(lot3, depot);
        assertThat(assignments.jobSiteRef(lot3).orElseThrow().address()).isEqualTo("Georg-Schumann-Straße 118");
    }
}
