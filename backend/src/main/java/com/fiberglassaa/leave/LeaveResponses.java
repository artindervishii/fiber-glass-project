package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.documents.DocumentService;
import com.fiberglassaa.documents.api.DocumentResponse;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.api.LeaveRequestResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Builds leave request responses with the names around them (employee, reviewer) in a few batched queries.
 * Attached documents are listed only to callers who may open them (the owner, or medical read in scope).
 */
@Component
class LeaveResponses {

    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final DocumentService documents;
    private final Clock clock;

    LeaveResponses(EmployeeDirectory employees, TeamDirectory teams, DocumentService documents, Clock clock) {
        this.employees = employees;
        this.teams = teams;
        this.documents = documents;
        this.clock = clock;
    }

    /** Whether the employee may still cancel the request on {@code today} (their own calendar day). */
    static boolean cancellable(LeaveRequest request, LocalDate today) {
        return switch (request.getStatus()) {
            case PENDING -> true;
            case APPROVED -> today.isBefore(request.getStartDate());
            case REJECTED, CANCELLED -> false;
        };
    }

    /** Last day an approved request can be cancelled: the day before the leave starts. */
    static @Nullable LocalDate cancellableUntil(LeaveRequest request) {
        return request.getStatus() == LeaveRequestStatus.APPROVED ? request.getStartDate().minusDays(1) : null;
    }

    LeaveRequestResponse one(LeaveRequest request) {
        return many(List.of(request)).getFirst();
    }

    List<LeaveRequestResponse> many(List<LeaveRequest> requests) {
        Map<UUID, UUID> reviewerOf = new HashMap<>();
        for (LeaveRequest request : requests) {
            if (request.getStatus() == LeaveRequestStatus.PENDING && !reviewerOf.containsKey(request.getEmployeeId())) {
                teams.supervisorsOf(request.getEmployeeId()).stream().findFirst()
                        .ifPresent(supervisor -> reviewerOf.put(request.getEmployeeId(), supervisor));
            }
        }
        Set<UUID> people = new HashSet<>(reviewerOf.values());
        requests.forEach(request -> {
            people.add(request.getEmployeeId());
            if (request.getDecidedByEmployeeId() != null) {
                people.add(request.getDecidedByEmployeeId());
            }
        });
        Map<UUID, EmployeeInfo> info = employees.findAll(people);

        Map<UUID, Boolean> documentsVisible = new HashMap<>();
        Set<UUID> documentIds = new HashSet<>();
        for (LeaveRequest request : requests) {
            boolean visible = documentsVisible.computeIfAbsent(request.getEmployeeId(),
                    documents::callerMayOpenDocumentsOf);
            if (visible) {
                request.getDocuments().forEach(document -> documentIds.add(document.getDocumentId()));
            }
        }
        Map<UUID, DocumentResponse> described = documents.describe(documentIds);

        return requests.stream().map(request -> {
            EmployeeInfo employee = info.get(request.getEmployeeId());
            UUID reviewerId = request.getDecidedAt() != null ? request.getDecidedByEmployeeId()
                    : request.getStatus() == LeaveRequestStatus.PENDING ? reviewerOf.get(request.getEmployeeId()) : null;
            EmployeeInfo reviewer = reviewerId == null ? null : info.get(reviewerId);
            EmployeeInfo decider = request.getDecidedByEmployeeId() == null ? null
                    : info.get(request.getDecidedByEmployeeId());
            LocalDate today = employee != null ? employee.today(clock) : LocalDate.now(clock);
            List<DocumentResponse> attached = Boolean.TRUE.equals(documentsVisible.get(request.getEmployeeId()))
                    ? request.getDocuments().stream().map(document -> described.get(document.getDocumentId()))
                    .filter(Objects::nonNull).toList()
                    : List.of();
            return new LeaveRequestResponse(request.getId(), request.getRequestNumber(), ref(request, employee),
                    request.getType(), request.getStartDate(), request.getEndDate(), request.getWorkingDays(),
                    request.getUnpaidDays(), request.getNote(), request.getStatus(), request.getSubmittedAt(),
                    reviewer == null ? null : reviewer.displayName(), reviewer == null ? null : reviewer.jobTitle(),
                    request.getDecidedAt(), decider == null ? null : decider.displayName(), request.getResponse(),
                    cancellable(request, today), cancellableUntil(request), request.isCertificateRequired(),
                    request.getCertificateDueOn(), attached, request.getVersion());
        }).toList();
    }

    private static EmployeeRef ref(LeaveRequest request, @Nullable EmployeeInfo employee) {
        return Optional.ofNullable(employee).map(EmployeeInfo::toRef)
                .orElseThrow(() -> new IllegalStateException("Leave request without employee " + request.getId()));
    }
}
