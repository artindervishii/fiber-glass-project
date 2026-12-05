package com.fiberglassaa.qualifications;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.qualifications.api.QualificationTypeRequest;
import com.fiberglassaa.qualifications.api.QualificationTypeResponse;
import java.time.Clock;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The catalogue of qualification types. Readers of other employees' qualifications (team or all) and managers list
 * it; managers (qualifications.manage) change it. A type with records can't be deleted, only deactivated.
 */
@Service
public class QualificationTypeService {

    private static final UUID NO_ID = new UUID(0, 0);
    private static final int DEFAULT_REMINDER_DAYS = 30;

    private final QualificationTypeRepository types;
    private final QualificationRepository qualifications;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    QualificationTypeService(QualificationTypeRepository types, QualificationRepository qualifications,
                             AccessScope accessScope, AuditService audit, Clock clock) {
        this.types = types;
        this.qualifications = qualifications;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<QualificationTypeResponse> list(boolean includeInactive) {
        Scope scope = accessScope.scopeOf(ScopedPermission.QUALIFICATIONS_READ).orElse(Scope.SELF);
        if (scope == Scope.SELF && !accessScope.has(GlobalPermission.QUALIFICATIONS_MANAGE)) {
            throw ApiException.forbidden();
        }
        Set<UUID> inUse = new HashSet<>(qualifications.findTypeIdsInUse());
        List<QualificationType> found = includeInactive ? types.findAllByOrderByNameAsc()
                : types.findByActiveTrueOrderByNameAsc();
        return found.stream().map(type -> QualificationMapper.toResponse(type, inUse.contains(type.getId()))).toList();
    }

    @Transactional
    public QualificationTypeResponse create(QualificationTypeRequest request) {
        accessScope.require(GlobalPermission.QUALIFICATIONS_MANAGE);
        String name = request.name().strip();
        requireFreeName(name, NO_ID);
        QualificationType type = types.saveAndFlush(new QualificationType(name, blankToNull(request.description()),
                request.defaultValidityMonths(), reminderDays(request), !Boolean.FALSE.equals(request.active()),
                clock.instant()));
        audit.record("QUALIFICATION_TYPE_CREATED", "QUALIFICATION_TYPE", type.getId(), null, details(type));
        return QualificationMapper.toResponse(type, false);
    }

    @Transactional
    public QualificationTypeResponse update(UUID typeId, QualificationTypeRequest request) {
        accessScope.require(GlobalPermission.QUALIFICATIONS_MANAGE);
        QualificationType type = find(typeId);
        requireVersion(request.version());
        Versions.require(type.getVersion(), request.version());
        String name = request.name().strip();
        requireFreeName(name, typeId);
        type.update(name, blankToNull(request.description()), request.defaultValidityMonths(), reminderDays(request),
                !Boolean.FALSE.equals(request.active()), clock.instant());
        types.flush();
        audit.record("QUALIFICATION_TYPE_UPDATED", "QUALIFICATION_TYPE", type.getId(), null, details(type));
        return QualificationMapper.toResponse(type, qualifications.existsByTypeId(typeId));
    }

    /** CONFLICT while records of the type exist: deactivate it instead. */
    @Transactional
    public void delete(UUID typeId) {
        accessScope.require(GlobalPermission.QUALIFICATIONS_MANAGE);
        QualificationType type = find(typeId);
        if (qualifications.existsByTypeId(typeId)) {
            throw ApiException.conflict("The type has qualification records. Deactivate it instead.");
        }
        types.delete(type);
        types.flush();
        audit.record("QUALIFICATION_TYPE_DELETED", "QUALIFICATION_TYPE", typeId, null, Map.of("name", type.getName()));
    }

    private QualificationType find(UUID typeId) {
        return types.findById(typeId).orElseThrow(() -> ApiException.notFound("Qualification type not found."));
    }

    private void requireFreeName(String name, UUID excludedId) {
        if (types.nameTaken(name, excludedId)) {
            throw ApiException.conflict("A qualification type with this name exists.");
        }
    }

    static void requireVersion(@Nullable Long version) {
        if (version == null) {
            throw ApiException.invalidField("version", FieldErrorCode.REQUIRED);
        }
    }

    private static int reminderDays(QualificationTypeRequest request) {
        return Objects.requireNonNullElse(request.reminderDays(), DEFAULT_REMINDER_DAYS);
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static Map<String, Object> details(QualificationType type) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("name", type.getName());
        details.put("reminderDays", type.getReminderDays());
        details.put("active", type.isActive());
        if (type.getDefaultValidityMonths() != null) {
            details.put("defaultValidityMonths", type.getDefaultValidityMonths());
        }
        return details;
    }
}
