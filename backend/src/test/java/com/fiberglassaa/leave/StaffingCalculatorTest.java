package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** "Crew 4 would have 5 of 8 on site. Minimum: 6." from the leave calendar drawing. */
class StaffingCalculatorTest {

    private static final LocalDate WEDNESDAY = LocalDate.of(2026, 12, 23);
    private static final LocalDate THURSDAY = LocalDate.of(2026, 12, 24);

    private final List<UUID> crew = IntStream.range(0, 8).mapToObj(i -> UUID.randomUUID()).toList();
    private final Set<UUID> members = crew.stream().collect(Collectors.toSet());
    private final UUID arben = crew.get(0);
    private final UUID ilir = crew.get(1);
    private final UUID besnik = crew.get(2);
    private final UUID outsider = UUID.randomUUID();

    private final List<EmployeeLeaveDay> leave = List.of(
            day(arben, WEDNESDAY, LeaveRequestStatus.APPROVED), day(arben, THURSDAY, LeaveRequestStatus.APPROVED),
            day(ilir, WEDNESDAY, LeaveRequestStatus.APPROVED),
            day(besnik, WEDNESDAY, LeaveRequestStatus.PENDING), day(besnik, THURSDAY, LeaveRequestStatus.PENDING),
            day(outsider, WEDNESDAY, LeaveRequestStatus.APPROVED));

    @Test
    void teamDaysCountApprovedLeaveAndWhatPendingRequestsWouldTake() {
        assertThat(StaffingCalculator.teamDays(members, 6, leave)).containsExactly(
                new StaffingCalculator.Day(WEDNESDAY, 8, 2, 1, 6, 5, false, true),
                new StaffingCalculator.Day(THURSDAY, 8, 1, 1, 7, 6, false, false));
        assertThat(StaffingCalculator.teamDays(members, null, leave))
                .noneMatch(day -> day.belowMinimum() || day.belowMinimumIfPendingApproved());
    }

    @Test
    void aRequestCountsItsRequesterAwayButNoOtherPendingLeave() {
        UUID fatos = crew.get(3);
        List<EmployeeLeaveDay> withOtherPending = new java.util.ArrayList<>(leave);
        withOtherPending.add(day(fatos, WEDNESDAY, LeaveRequestStatus.PENDING));

        assertThat(StaffingCalculator.requestDays(besnik, List.of(WEDNESDAY, THURSDAY), members, 6, withOtherPending))
                .containsExactly(new StaffingCalculator.RequestDay(WEDNESDAY, 8, 5, 6, true),
                        new StaffingCalculator.RequestDay(THURSDAY, 8, 6, 7, false));
        // Someone outside the team takes nobody off its site.
        assertThat(StaffingCalculator.requestDays(outsider, List.of(WEDNESDAY), members, 6, leave))
                .containsExactly(new StaffingCalculator.RequestDay(WEDNESDAY, 8, 6, 6, false));
    }

    private static EmployeeLeaveDay day(UUID employee, LocalDate date, LeaveRequestStatus status) {
        return new EmployeeLeaveDay(employee, UUID.randomUUID(), date, LeaveType.ANNUAL, status, true);
    }
}
