package com.fiberglassaa.corrections;

import com.fiberglassaa.corrections.api.CorrectionStatus;
import com.fiberglassaa.corrections.api.CorrectionType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Correction lookups for other modules (timesheet days, attendance open issues). No permission checks. */
@Service
@Transactional(readOnly = true)
public class CorrectionQueries {

    /** A correction request as other modules see it. */
    public record CorrectionSummary(UUID id, LocalDate date, @Nullable UUID sessionId, CorrectionType type,
                                    CorrectionStatus status, Instant submittedAt) {
    }

    private final TimeCorrectionRepository corrections;

    CorrectionQueries(TimeCorrectionRepository corrections) {
        this.corrections = corrections;
    }

    /** Requests for work days in the range, cancelled ones left out, newest first. */
    public List<CorrectionSummary> forDays(UUID employeeId, LocalDate from, LocalDate to) {
        return corrections.findByEmployeeIdAndWorkDateBetween(employeeId, from, to).stream()
                .filter(c -> c.getStatus() != CorrectionStatus.CANCELLED)
                .sorted(Comparator.comparing(TimeCorrection::getSubmittedAt).reversed())
                .map(c -> new CorrectionSummary(c.getId(), c.getWorkDate(), c.getSessionId(), c.getType(),
                        c.getStatus(), c.getSubmittedAt()))
                .toList();
    }

    /** Work days in the range with a pending request. */
    public Set<LocalDate> pendingDates(UUID employeeId, LocalDate from, LocalDate to) {
        return corrections.findByEmployeeIdAndWorkDateBetween(employeeId, from, to).stream()
                .filter(c -> c.getStatus() == CorrectionStatus.PENDING)
                .map(TimeCorrection::getWorkDate)
                .collect(Collectors.toSet());
    }

    /** Pending requests of the given employees, e.g. a reviewer's queue size. */
    public long countPending(Collection<UUID> employeeIds) {
        if (employeeIds.isEmpty()) {
            return 0;
        }
        return corrections.countByStatusAndEmployeeIdIn(CorrectionStatus.PENDING, Set.copyOf(employeeIds));
    }

    /** Sessions of the employee with a pending request. */
    public Set<UUID> pendingSessionIds(UUID employeeId) {
        return corrections.findByEmployeeIdAndStatus(employeeId, CorrectionStatus.PENDING).stream()
                .map(TimeCorrection::getSessionId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }
}
