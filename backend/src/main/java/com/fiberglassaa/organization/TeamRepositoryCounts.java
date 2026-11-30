package com.fiberglassaa.organization;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Helpers turning the grouped team queries into maps (no N+1 on team lists). */
final class TeamRepositoryCounts {

    private TeamRepositoryCounts() {
    }

    static Map<UUID, Integer> memberCounts(TeamRepository teams, Collection<UUID> teamIds) {
        Map<UUID, Integer> counts = new HashMap<>();
        if (!teamIds.isEmpty()) {
            for (Object[] row : teams.countMembers(teamIds)) {
                counts.put((UUID) row[0], ((Number) row[1]).intValue());
            }
        }
        return counts;
    }

    static Map<UUID, List<UUID>> supervisors(TeamRepository teams, Collection<UUID> teamIds) {
        Map<UUID, List<UUID>> result = new HashMap<>();
        if (!teamIds.isEmpty()) {
            for (Object[] row : teams.findSupervisorPairs(teamIds)) {
                result.computeIfAbsent((UUID) row[0], key -> new java.util.ArrayList<>()).add((UUID) row[1]);
            }
        }
        return result;
    }
}
