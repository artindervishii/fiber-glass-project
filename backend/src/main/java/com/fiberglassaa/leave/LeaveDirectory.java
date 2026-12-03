package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Leave request lookups for other modules (e.g. the text of a "leave approved" notification).
 * No permission checks here: callers check access first.
 */
@Service
@Transactional(readOnly = true)
public class LeaveDirectory {

    private final LeaveRequestRepository requests;

    public LeaveDirectory(LeaveRequestRepository requests) {
        this.requests = requests;
    }

    /** What other modules may know about a leave request. */
    public record LeaveRequestInfo(UUID id, UUID employeeId, LeaveType type, LocalDate startDate, LocalDate endDate,
                                   int workingDays, LeaveRequestStatus status, @Nullable UUID decidedByEmployeeId) {
    }

    /** Pending (undecided) requests of the given employees, e.g. a reviewer's queue size. */
    public long countPending(Collection<UUID> employeeIds) {
        if (employeeIds.isEmpty()) {
            return 0;
        }
        return requests.countByStatusForEmployees(LeaveRequestStatus.PENDING, Set.copyOf(employeeIds));
    }

    public Optional<LeaveRequestInfo> find(UUID leaveRequestId) {
        return requests.findById(leaveRequestId).map(LeaveDirectory::info);
    }

    /** The leave request each of the given documents is attached to (a certificate to its sick leave). */
    public Map<UUID, LeaveRequestInfo> byAttachedDocuments(Collection<UUID> documentIds) {
        Map<UUID, LeaveRequestInfo> result = new HashMap<>();
        if (!documentIds.isEmpty()) {
            for (Object[] row : requests.findByAttachedDocuments(Set.copyOf(documentIds))) {
                result.put((UUID) row[0], info((LeaveRequest) row[1]));
            }
        }
        return result;
    }

    private static LeaveRequestInfo info(LeaveRequest request) {
        return new LeaveRequestInfo(request.getId(), request.getEmployeeId(), request.getType(),
                request.getStartDate(), request.getEndDate(), request.getWorkingDays(), request.getStatus(),
                request.getDecidedByEmployeeId());
    }
}
