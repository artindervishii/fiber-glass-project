package com.fiberglassaa.corrections;

import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.corrections.api.CorrectionReason;
import com.fiberglassaa.corrections.api.CorrectionStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Time corrections for the global search, read-only, with the review queue's scope (corrections.read). */
@Service
public class CorrectionSearch {

    public record Hit(UUID id, UUID employeeId, LocalDate date, CorrectionReason reason, CorrectionStatus status) {
    }

    public record Hits(long total, List<Hit> items) {
    }

    private static final UUID NO_ID = new UUID(0, 0);

    private final TimeCorrectionRepository corrections;
    private final AccessScope accessScope;

    CorrectionSearch(TimeCorrectionRepository corrections, AccessScope accessScope) {
        this.corrections = corrections;
        this.accessScope = accessScope;
    }

    /**
     * Corrections of the given employees (those whose name or number matched the search): pending first, then the
     * most recently submitted. Corrections have no number of their own to match.
     */
    @Transactional(readOnly = true)
    public Hits search(Collection<UUID> employeeIds, int limit) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.CORRECTIONS_READ);
        if (filter.isEmpty() || employeeIds.isEmpty()) {
            return new Hits(0, List.of());
        }
        Page<TimeCorrection> page = corrections.rankedSearch(filter.all(), withPlaceholder(filter.employeeIds()),
                employeeIds, PageRequest.of(0, limit));
        return new Hits(page.getTotalElements(), page.map(CorrectionSearch::hit).getContent());
    }

    /** The given corrections the caller may read, in no particular order. */
    @Transactional(readOnly = true)
    public List<Hit> visible(Collection<UUID> correctionIds) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.CORRECTIONS_READ);
        if (correctionIds.isEmpty() || filter.isEmpty()) {
            return List.of();
        }
        return corrections.findAllById(correctionIds).stream()
                .filter(correction -> filter.allows(correction.getEmployeeId()))
                .map(CorrectionSearch::hit)
                .toList();
    }

    private static Hit hit(TimeCorrection correction) {
        return new Hit(correction.getId(), correction.getEmployeeId(), correction.getWorkDate(),
                correction.getReasonCode(), correction.getStatus());
    }

    private static Set<UUID> withPlaceholder(Set<UUID> ids) {
        Set<UUID> result = new HashSet<>(ids);
        result.add(NO_ID);
        return result;
    }
}
