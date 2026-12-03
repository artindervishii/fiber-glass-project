package com.fiberglassaa.corrections;

import com.fiberglassaa.attendance.AttendanceCorrections;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.TimeCorrectionCancelled;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.TimeCorrectionSubmitted;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.corrections.api.ApproveTimeCorrectionRequest;
import com.fiberglassaa.corrections.api.CorrectionStatus;
import com.fiberglassaa.corrections.api.CreateTimeCorrectionRequest;
import com.fiberglassaa.corrections.api.RejectTimeCorrectionRequest;
import com.fiberglassaa.corrections.api.TimeCorrectionPreviewResponse;
import com.fiberglassaa.corrections.api.TimeCorrectionResponse;
import com.fiberglassaa.corrections.api.TimeValues;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Time correction requests: employees submit and cancel their own, reviewers (corrections.approve.team/all)
 * approve or reject others'. Approval changes the attendance records in the same transaction.
 */
@Service
public class TimeCorrectionService {

    private static final UUID NO_ID = new UUID(0, 0);
    private static final Set<String> SORTABLE = Set.of("submittedAt", "workDate");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "submittedAt");

    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AttendanceCorrections attendance;
    private final TimeCorrectionRepository corrections;
    private final AuditService audit;
    private final ApplicationEventPublisher publisher;
    private final Clock clock;

    TimeCorrectionService(AccessScope accessScope, CurrentUserProvider currentUser, EmployeeDirectory employees, TeamDirectory teams,
                          AttendanceCorrections attendance, TimeCorrectionRepository corrections, AuditService audit,
                          ApplicationEventPublisher publisher, Clock clock) {
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.employees = employees;
        this.teams = teams;
        this.attendance = attendance;
        this.corrections = corrections;
        this.audit = audit;
        this.publisher = publisher;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<TimeCorrectionResponse> listMine(@Nullable CorrectionStatus status, Pageable pageable) {
        UUID me = accessScope.currentEmployeeId();
        accessScope.require(ScopedPermission.CORRECTIONS_READ, me);
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        Page<TimeCorrection> result = status == null
                ? corrections.findByEmployeeId(me, page)
                : corrections.findByEmployeeIdAndStatus(me, status, page);
        return page(result);
    }

    @Transactional(readOnly = true)
    public TimeCorrectionResponse getMine(UUID correctionId) {
        UUID me = accessScope.currentEmployeeId();
        accessScope.require(ScopedPermission.CORRECTIONS_READ, me);
        return toResponse(corrections.findByIdAndEmployeeId(correctionId, me).orElseThrow(TimeCorrectionService::notFound));
    }

    /** The day's worked minutes now and if the request were approved; nothing is stored. */
    @Transactional(readOnly = true)
    public TimeCorrectionPreviewResponse preview(CreateTimeCorrectionRequest request) {
        UUID me = accessScope.requireSelf(GlobalPermission.CORRECTIONS_REQUEST);
        AttendanceCorrections.Preview preview = previewChecked(me, request);
        return new TimeCorrectionPreviewResponse(preview.currentWorkedMinutes(), preview.requestedWorkedMinutes());
    }

    @Transactional
    public TimeCorrectionResponse create(CreateTimeCorrectionRequest request) {
        UUID me = accessScope.requireSelf(GlobalPermission.CORRECTIONS_REQUEST);
        // Same checks and calculation as the preview, so "New total for this day" matches the submitted request.
        AttendanceCorrections.Preview preview = previewChecked(me, request);
        TimeValues requested = request.requested();
        TimeValues original = preview.originalStartAt() == null && preview.originalEndAt() == null
                && preview.originalBreakMinutes() == null
                ? null
                : new TimeValues(preview.originalStartAt(), preview.originalEndAt(), preview.originalBreakMinutes());
        TimeCorrection correction = corrections.saveAndFlush(new TimeCorrection(me, request.date(), request.sessionId(),
                request.type(), request.reasonCode(), request.note(), original, requested,
                preview.requestedWorkedMinutes(), clock.instant()));
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("type", request.type().name());
        details.put("reason", request.reasonCode().name());
        details.put("date", request.date().toString());
        details.put("requested", values(requested));
        audit.record("TIME_CORRECTION_REQUESTED", "TIME_CORRECTION", correction.getId(), me, details);
        publisher.publishEvent(new TimeCorrectionSubmitted(correction.getId(), me, request.date(),
                request.type().name(), request.reasonCode().name()));
        return toResponse(correction);
    }

    @Transactional
    public TimeCorrectionResponse cancelMine(UUID correctionId) {
        UUID me = accessScope.requireSelf(GlobalPermission.CORRECTIONS_REQUEST);
        TimeCorrection correction = corrections.findByIdAndEmployeeId(correctionId, me)
                .orElseThrow(TimeCorrectionService::notFound);
        requirePending(correction);
        correction.cancel(clock.instant());
        corrections.flush();
        audit.record("TIME_CORRECTION_CANCELLED", "TIME_CORRECTION", correction.getId(), me, Map.of());
        publisher.publishEvent(new TimeCorrectionCancelled(correction.getId(), me));
        return toResponse(correction);
    }

    /** Review queue: the caller's scope (corrections.read.*), optionally one employee or team, newest first. */
    @Transactional(readOnly = true)
    public PageResponse<TimeCorrectionResponse> list(@Nullable CorrectionStatus status, @Nullable UUID employeeId,
                                                     @Nullable UUID teamId, Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        if (employeeId != null) {
            accessScope.require(ScopedPermission.CORRECTIONS_READ, employeeId);
        }
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.CORRECTIONS_READ);
        if (filter.isEmpty()) {
            return PageResponse.of(Page.<TimeCorrectionResponse>empty(page));
        }
        Set<UUID> members = teamId == null ? Set.of(NO_ID) : withPlaceholder(teams.membersOf(List.of(teamId)));
        Page<TimeCorrection> result = corrections.search(filter.all(), withPlaceholder(filter.employeeIds()),
                teamId != null, members, employeeId, status, page);
        return page(result);
    }

    @Transactional(readOnly = true)
    public TimeCorrectionResponse get(UUID correctionId) {
        TimeCorrection correction = corrections.findById(correctionId).orElseThrow(TimeCorrectionService::notFound);
        accessScope.require(ScopedPermission.CORRECTIONS_READ, correction.getEmployeeId());
        return toResponse(correction);
    }

    @Transactional
    public TimeCorrectionResponse approve(UUID correctionId, ApproveTimeCorrectionRequest request) {
        TimeCorrection correction = corrections.findById(correctionId).orElseThrow(TimeCorrectionService::notFound);
        accessScope.require(ScopedPermission.CORRECTIONS_APPROVE, correction.getEmployeeId());
        requirePending(correction);
        TimeValues requested = correction.requested();
        UUID sessionId = attendance.apply(correction.getEmployeeId(), correction.getId(),
                new AttendanceCorrections.Change(correction.getWorkDate(), correction.getSessionId(),
                        requested.startAt(), requested.endAt(), requested.breakMinutes()));
        Instant now = clock.instant();
        correction.approve(accessScope.currentUserId(), request.response(), sessionId, now);
        corrections.flush();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("sessionId", sessionId.toString());
        details.put("original", values(correction.original()));
        details.put("requested", values(requested));
        audit.record("TIME_CORRECTION_APPROVED", "TIME_CORRECTION", correction.getId(), correction.getEmployeeId(),
                details);
        publisher.publishEvent(new TimeCorrectionDecided(correction.getId(), correction.getEmployeeId(),
                correction.getWorkDate(), Decision.APPROVED, now, currentUser.current().employeeId()));
        return toResponse(correction);
    }

    @Transactional
    public TimeCorrectionResponse reject(UUID correctionId, RejectTimeCorrectionRequest request) {
        TimeCorrection correction = corrections.findById(correctionId).orElseThrow(TimeCorrectionService::notFound);
        accessScope.require(ScopedPermission.CORRECTIONS_APPROVE, correction.getEmployeeId());
        requirePending(correction);
        TimeValues proposal = request.proposal();
        if (proposal != null && proposal.startAt() != null && proposal.endAt() != null
                && !proposal.endAt().isAfter(proposal.startAt())) {
            throw ApiException.invalidField("proposal.endAt", FieldErrorCode.INVALID);
        }
        boolean emptyProposal = proposal != null && proposal.startAt() == null && proposal.endAt() == null
                && proposal.breakMinutes() == null;
        Instant now = clock.instant();
        correction.reject(accessScope.currentUserId(), request.response(), emptyProposal ? null : proposal, now);
        corrections.flush();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("requested", values(correction.requested()));
        details.put("proposal", values(correction.proposal()));
        audit.record("TIME_CORRECTION_REJECTED", "TIME_CORRECTION", correction.getId(), correction.getEmployeeId(),
                details);
        publisher.publishEvent(new TimeCorrectionDecided(correction.getId(), correction.getEmployeeId(),
                correction.getWorkDate(), Decision.REJECTED, now, currentUser.current().employeeId()));
        return toResponse(correction);
    }

    /** Field checks, the one-pending-request rule and the attendance checks, then the approval run as a preview. */
    private AttendanceCorrections.Preview previewChecked(UUID me, CreateTimeCorrectionRequest request) {
        requireValuesForType(request);
        if (request.sessionId() != null
                && corrections.existsBySessionIdAndStatus(request.sessionId(), CorrectionStatus.PENDING)) {
            throw ApiException.conflict("A correction for this session is already pending.");
        }
        TimeValues requested = request.requested();
        return attendance.preview(me, new AttendanceCorrections.Change(request.date(), request.sessionId(),
                requested.startAt(), requested.endAt(), requested.breakMinutes()));
    }

    /** Required values per correction type; field errors for the form. */
    private static void requireValuesForType(CreateTimeCorrectionRequest request) {
        TimeValues requested = request.requested();
        List<ApiFieldError> errors = new ArrayList<>();
        boolean needsSession = switch (request.type()) {
            case MISSING_START -> {
                require(errors, requested.startAt() != null, "requested.startAt");
                if (request.sessionId() == null) {
                    require(errors, requested.endAt() != null, "requested.endAt");
                }
                yield false;
            }
            case MISSING_END -> {
                require(errors, requested.endAt() != null, "requested.endAt");
                yield true;
            }
            case WRONG_TIMES -> {
                require(errors, requested.startAt() != null || requested.endAt() != null, "requested.startAt");
                yield true;
            }
            case WRONG_BREAK -> {
                require(errors, requested.breakMinutes() != null, "requested.breakMinutes");
                yield true;
            }
        };
        if (needsSession) {
            require(errors, request.sessionId() != null, "sessionId");
        }
        if (!errors.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, null, errors);
        }
    }

    private static void require(List<ApiFieldError> errors, boolean present, String field) {
        if (!present) {
            errors.add(new ApiFieldError(field, FieldErrorCode.REQUIRED));
        }
    }

    private static void requirePending(TimeCorrection correction) {
        if (correction.getStatus() != CorrectionStatus.PENDING) {
            throw new ApiException(ErrorCode.CORRECTION_NOT_PENDING);
        }
    }

    private PageResponse<TimeCorrectionResponse> page(Page<TimeCorrection> page) {
        Names names = names(page.getContent());
        return PageResponse.of(page, correction -> CorrectionMapper.toResponse(correction,
                names.employees().get(correction.getEmployeeId()), names.reviewerOf(correction)));
    }

    private TimeCorrectionResponse toResponse(TimeCorrection correction) {
        Names names = names(List.of(correction));
        return CorrectionMapper.toResponse(correction, names.employees().get(correction.getEmployeeId()),
                names.reviewerOf(correction));
    }

    /** Employee references, deciders' names and the first supervisor of employees with pending requests. */
    private record Names(Map<UUID, EmployeeRef> employees, Map<UUID, String> deciders, Map<UUID, String> reviewers) {

        @Nullable String reviewerOf(TimeCorrection correction) {
            return switch (correction.getStatus()) {
                case APPROVED, REJECTED -> correction.getDecidedByUserId() == null ? null
                        : deciders.get(correction.getDecidedByUserId());
                case PENDING -> reviewers.get(correction.getEmployeeId());
                case CANCELLED -> null;
            };
        }
    }

    private Names names(List<TimeCorrection> page) {
        Set<UUID> employeeIds = new HashSet<>();
        Set<UUID> deciderIds = new HashSet<>();
        Set<UUID> pendingEmployees = new HashSet<>();
        for (TimeCorrection correction : page) {
            employeeIds.add(correction.getEmployeeId());
            if (correction.getDecidedByUserId() != null) {
                deciderIds.add(correction.getDecidedByUserId());
            }
            if (correction.getStatus() == CorrectionStatus.PENDING) {
                pendingEmployees.add(correction.getEmployeeId());
            }
        }
        Map<UUID, UUID> firstSupervisor = new HashMap<>();
        for (UUID employeeId : pendingEmployees) {
            List<UUID> supervisors = teams.supervisorsOf(employeeId);
            if (!supervisors.isEmpty()) {
                firstSupervisor.put(employeeId, supervisors.getFirst());
            }
        }
        Map<UUID, EmployeeRef> supervisorRefs = employees.refs(new HashSet<>(firstSupervisor.values()));
        Map<UUID, String> reviewers = new HashMap<>();
        firstSupervisor.forEach((employeeId, supervisorId) -> {
            EmployeeRef ref = supervisorRefs.get(supervisorId);
            if (ref != null) {
                reviewers.put(employeeId, ref.displayName());
            }
        });
        return new Names(employees.refs(employeeIds), employees.displayNamesByUserIds(deciderIds), reviewers);
    }

    private static Map<String, Object> values(@Nullable TimeValues values) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (values != null) {
            result.put("startAt", values.startAt() == null ? null : values.startAt().toString());
            result.put("endAt", values.endAt() == null ? null : values.endAt().toString());
            result.put("breakMinutes", values.breakMinutes());
        }
        return result;
    }

    private static Set<UUID> withPlaceholder(Set<UUID> ids) {
        Set<UUID> result = new HashSet<>(ids);
        result.add(NO_ID);
        return result;
    }

    private static ApiException notFound() {
        return ApiException.notFound("Time correction not found.");
    }
}
