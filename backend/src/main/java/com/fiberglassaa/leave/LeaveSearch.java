package com.fiberglassaa.leave;

import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Leave requests for the global search, with the management list's scope (leave.read). */
@Service
public class LeaveSearch {

    public record Hit(UUID id, String requestNumber, UUID employeeId, LeaveType type, LeaveRequestStatus status,
                      LocalDate startDate) {
    }

    public record Hits(long total, List<Hit> items) {
    }

    private static final UUID NO_ID = new UUID(0, 0);

    private final LeaveRequestRepository requests;
    private final AccessScope accessScope;

    LeaveSearch(LeaveRequestRepository requests, AccessScope accessScope) {
        this.requests = requests;
        this.accessScope = accessScope;
    }

    /**
     * Requests whose number contains the term (lower case, no wildcards) or that belong to one of the given
     * employees (those whose name matched).
     */
    @Transactional(readOnly = true)
    public Hits search(String term, Collection<UUID> employeeIds, int limit) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.LEAVE_READ);
        if (filter.isEmpty()) {
            return new Hits(0, List.of());
        }
        Page<LeaveRequest> page = requests.rankedSearch(filter.all(), withPlaceholder(filter.employeeIds()), term,
                employeeIds.isEmpty() ? Set.of(NO_ID) : employeeIds, PageRequest.of(0, limit));
        return new Hits(page.getTotalElements(), page.map(LeaveSearch::hit).getContent());
    }

    /** The given requests the caller may read, in no particular order. */
    @Transactional(readOnly = true)
    public List<Hit> visible(Collection<UUID> leaveRequestIds) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.LEAVE_READ);
        if (leaveRequestIds.isEmpty() || filter.isEmpty()) {
            return List.of();
        }
        return requests.findAllByIdIn(leaveRequestIds).stream()
                .filter(request -> filter.allows(request.getEmployeeId()))
                .map(LeaveSearch::hit)
                .toList();
    }

    private static Hit hit(LeaveRequest request) {
        return new Hit(request.getId(), request.getRequestNumber(), request.getEmployeeId(), request.getType(),
                request.getStatus(), request.getStartDate());
    }

    private static Set<UUID> withPlaceholder(Set<UUID> ids) {
        return ids.isEmpty() ? Set.of(NO_ID) : ids;
    }
}
