package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** Crew on site per day for one team, from its members' pending and approved leave days. */
final class StaffingCalculator {

    private StaffingCalculator() {
    }

    /**
     * One day of a team. {@code onSite} counts approved leave only; {@code onSiteIfPendingApproved} also takes
     * pending requests away. A team without a minimum is never below it.
     */
    record Day(LocalDate date, int members, int approvedAbsent, int pendingAbsent, int onSite,
               int onSiteIfPendingApproved, boolean belowMinimum, boolean belowMinimumIfPendingApproved) {
    }

    /** Days on which at least one member has leave, in date order; on other days every member is on site. */
    static List<Day> teamDays(Set<UUID> members, @Nullable Integer minCrew, List<EmployeeLeaveDay> leave) {
        Map<LocalDate, Set<UUID>> approved = new TreeMap<>();
        Map<LocalDate, Set<UUID>> pending = new TreeMap<>();
        for (EmployeeLeaveDay day : leave) {
            if (!members.contains(day.employeeId())) {
                continue;
            }
            Map<LocalDate, Set<UUID>> target = day.status() == LeaveRequestStatus.APPROVED ? approved : pending;
            target.computeIfAbsent(day.date(), date -> new HashSet<>()).add(day.employeeId());
            approved.computeIfAbsent(day.date(), date -> new HashSet<>());
        }
        List<Day> days = new ArrayList<>();
        approved.forEach((date, away) -> {
            Set<UUID> waiting = new HashSet<>(pending.getOrDefault(date, Set.of()));
            waiting.removeAll(away);
            int onSite = members.size() - away.size();
            int ifPending = onSite - waiting.size();
            days.add(new Day(date, members.size(), away.size(), waiting.size(), onSite, ifPending,
                    below(onSite, minCrew), below(ifPending, minCrew)));
        });
        return days;
    }

    /**
     * The days of one request if it were approved: the requester is away besides the members with approved leave;
     * other pending requests are left out.
     */
    record RequestDay(LocalDate date, int members, int onSite, int onSiteWithoutRequest, boolean belowMinimum) {
    }

    static List<RequestDay> requestDays(UUID requester, List<LocalDate> requestDates, Set<UUID> members,
                                        @Nullable Integer minCrew, List<EmployeeLeaveDay> leave) {
        Map<LocalDate, Set<UUID>> approved = new TreeMap<>();
        for (EmployeeLeaveDay day : leave) {
            if (day.status() == LeaveRequestStatus.APPROVED && members.contains(day.employeeId())
                    && !day.employeeId().equals(requester)) {
                approved.computeIfAbsent(day.date(), date -> new HashSet<>()).add(day.employeeId());
            }
        }
        List<RequestDay> days = new ArrayList<>();
        for (LocalDate date : requestDates) {
            int without = members.size() - approved.getOrDefault(date, Set.of()).size();
            int with = members.contains(requester) ? without - 1 : without;
            days.add(new RequestDay(date, members.size(), with, without, below(with, minCrew)));
        }
        return days;
    }

    private static boolean below(int onSite, @Nullable Integer minCrew) {
        return minCrew != null && onSite < minCrew;
    }
}
