package com.fiberglassaa.qualifications;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.QualificationRenewed;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.documents.DocumentService;
import com.fiberglassaa.documents.api.DocumentCategory;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.EmployeeQuery;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.qualifications.QualificationMapper.Evaluated;
import com.fiberglassaa.qualifications.api.QualificationListResponse;
import com.fiberglassaa.qualifications.api.QualificationMatrixCell;
import com.fiberglassaa.qualifications.api.QualificationMatrixResponse;
import com.fiberglassaa.qualifications.api.QualificationMatrixRow;
import com.fiberglassaa.qualifications.api.QualificationRequest;
import com.fiberglassaa.qualifications.api.QualificationResponse;
import com.fiberglassaa.qualifications.api.QualificationStatus;
import com.fiberglassaa.qualifications.api.QualificationSummaryResponse;
import com.fiberglassaa.reports.TableExports;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportFormat;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Employees' qualifications and certificates. Reading follows qualifications.read (self in the app; team and all in
 * the dashboard); managers (qualifications.manage) also read and change the records of employees they may read
 * (employees.read). Lists are computed in memory from the records in scope, because the status depends on each
 * employee's own today; the number of records per company is small.
 */
@Service
public class QualificationService {

    private static final Set<String> SORTABLE = Set.of("expiresOn", "employee", "type");
    private static final List<ReportColumn> EXPORT_COLUMNS = List.of(
            new ReportColumn("employeeNumber", ReportColumnType.TEXT),
            new ReportColumn("employeeName", ReportColumnType.TEXT),
            new ReportColumn("team", ReportColumnType.TEXT),
            new ReportColumn("qualification", ReportColumnType.TEXT),
            new ReportColumn("issuedOn", ReportColumnType.DATE),
            new ReportColumn("expiresOn", ReportColumnType.DATE),
            new ReportColumn("status", ReportColumnType.TEXT),
            new ReportColumn("daysUntilExpiry", ReportColumnType.NUMBER),
            new ReportColumn("certificateNumber", ReportColumnType.TEXT),
            new ReportColumn("issuer", ReportColumnType.TEXT),
            new ReportColumn("certificateAttached", ReportColumnType.BOOLEAN));
    private static final Sort DEFAULT_SORT = Sort.by("expiresOn");
    /** The current record of a type comes first: no expiry, then the latest expiry, then the latest issue date. */
    private static final Comparator<Evaluated> CURRENT_FIRST = Comparator
            .comparing((Evaluated row) -> row.qualification().getExpiresOn(),
                    Comparator.nullsFirst(Comparator.<LocalDate>reverseOrder()))
            .thenComparing(row -> row.qualification().getIssuedOn(), Comparator.reverseOrder());

    private final QualificationRepository qualifications;
    private final QualificationTypeRepository types;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final DocumentService documents;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    QualificationService(QualificationRepository qualifications, QualificationTypeRepository types,
                         EmployeeDirectory employees, TeamDirectory teams, DocumentService documents,
                         AccessScope accessScope, AuditService audit, ApplicationEventPublisher events, Clock clock) {
        this.qualifications = qualifications;
        this.types = types;
        this.employees = employees;
        this.teams = teams;
        this.documents = documents;
        this.accessScope = accessScope;
        this.audit = audit;
        this.events = events;
        this.clock = clock;
    }

    /** Filters of the dashboard list; all optional. */
    public record ListQuery(@Nullable UUID employeeId, @Nullable UUID teamId, @Nullable UUID typeId,
                            @Nullable QualificationStatus status, @Nullable String q) {
    }

    /** The caller's own qualifications (app). */
    @Transactional(readOnly = true)
    public QualificationListResponse mine() {
        UUID me = accessScope.currentEmployeeId();
        if (!accessScope.can(ScopedPermission.QUALIFICATIONS_READ, me)) {
            throw ApiException.forbidden();
        }
        return ofEmployee(me);
    }

    /** One employee's qualifications: NOT_FOUND for an unknown employee, FORBIDDEN outside the caller's scope. */
    @Transactional(readOnly = true)
    public QualificationListResponse ofEmployeeChecked(UUID employeeId) {
        if (!employees.exists(employeeId)) {
            throw ApiException.notFound("Employee not found.");
        }
        if (!mayRead(employeeId)) {
            throw ApiException.forbidden();
        }
        return ofEmployee(employeeId);
    }

    private QualificationListResponse ofEmployee(UUID employeeId) {
        List<Evaluated> rows = evaluate(qualifications.findByEmployeeId(employeeId));
        rows.sort(Comparator.comparingInt((Evaluated row) -> QualificationStatusCalculator.urgency(row.status()))
                .thenComparing(row -> row.qualification().getExpiresOn(), Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(row -> row.type().getName(), String.CASE_INSENSITIVE_ORDER));
        return new QualificationListResponse(rows.stream().map(row -> row.toResponse(clock)).toList());
    }

    /** The dashboard list: records of employees in scope, filtered and sorted (expiresOn, employee, type). */
    @Transactional(readOnly = true)
    public PageResponse<QualificationResponse> list(ListQuery query, Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        List<Evaluated> matching = matching(dashboardReadScope(), query, page.getSort());
        int from = (int) Math.min(page.getOffset(), matching.size());
        int to = Math.min(from + page.getPageSize(), matching.size());
        List<QualificationResponse> items = matching.subList(from, to).stream().map(row -> row.toResponse(clock))
                .toList();
        int totalPages = page.getPageSize() == 0 ? 0 : (matching.size() + page.getPageSize() - 1) / page.getPageSize();
        return new PageResponse<>(items, page.getPageNumber(), page.getPageSize(), matching.size(), totalPages);
    }

    /**
     * The dashboard list with its filters and sort as one CSV or XLSX table (every matching record), for
     * qualifications.manage or qualifications.read with ALL scope. No notes. Audited as an export.
     */
    @Transactional(readOnly = true)
    public TableExports.Table export(ListQuery query, Sort sort, ReportFormat format) {
        if (format == ReportFormat.PDF) {
            throw ApiException.invalidField("format", FieldErrorCode.INVALID);
        }
        if (!accessScope.has(GlobalPermission.QUALIFICATIONS_MANAGE)
                && accessScope.scopeOf(ScopedPermission.QUALIFICATIONS_READ).orElse(Scope.SELF) != Scope.ALL) {
            throw ApiException.forbidden();
        }
        Sort order = Pagination.restrictSort(PageRequest.of(0, 1, sort), SORTABLE, DEFAULT_SORT).getSort();
        List<Evaluated> matching = matching(dashboardReadScope(), query, order);
        Map<UUID, IdName> teamOf = teams.teamsOf(matching.stream().map(row -> row.employee().id())
                .collect(Collectors.toSet()));
        List<List<?>> rows = new ArrayList<>(matching.size());
        for (Evaluated row : matching) {
            Qualification q = row.qualification();
            rows.add(Arrays.asList(row.employee().employeeNumber(), row.employee().displayName(),
                    teamOf.containsKey(row.employee().id()) ? teamOf.get(row.employee().id()).name() : null,
                    row.type().getName(), q.getIssuedOn().toString(),
                    q.getExpiresOn() == null ? null : q.getExpiresOn().toString(), row.status().name(),
                    QualificationStatusCalculator.daysUntilExpiry(q.getExpiresOn(), row.employee().today(clock)),
                    q.getCertificateNumber(), q.getIssuer(), q.getDocumentId() != null));
        }
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("format", format.name());
        details.put("rowCount", rows.size());
        if (query.teamId() != null) {
            details.put("teamId", query.teamId().toString());
        }
        if (query.typeId() != null) {
            details.put("typeId", query.typeId().toString());
        }
        if (query.status() != null) {
            details.put("status", query.status().name());
        }
        audit.recordAccess("QUALIFICATIONS_EXPORTED", "QUALIFICATION", null, query.employeeId(), details);
        LocalDate today = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        return new TableExports.Table("qualifications-" + today + "." + TableExports.extension(format), format,
                "Qualifications", "", EXPORT_COLUMNS, rows);
    }

    /**
     * Counts for the caller's scope: per active employee and active type only the current record (latest expiry),
     * so a renewed certificate no longer counts as expired.
     */
    @Transactional(readOnly = true)
    public QualificationSummaryResponse summary(@Nullable UUID teamId) {
        EmployeeFilter scope = dashboardReadScope();
        List<Evaluated> current = currentRecords(evaluate(recordsOf(narrow(scope, null, teamId))));
        long valid = current.stream().filter(row -> row.status() == QualificationStatus.VALID).count();
        long expiring = current.stream().filter(row -> row.status() == QualificationStatus.EXPIRING_SOON).count();
        long expired = current.stream().filter(row -> row.status() == QualificationStatus.EXPIRED).count();
        long withIssues = current.stream().filter(row -> row.status() != QualificationStatus.VALID)
                .map(row -> row.employee().id()).distinct().count();
        return new QualificationSummaryResponse(valid, expiring, expired, withIssues);
    }

    /**
     * The summary for the dashboard start page, for callers who read qualifications of others (TEAM or ALL, or
     * managers); empty for everyone else instead of FORBIDDEN.
     */
    @Transactional(readOnly = true)
    public Optional<QualificationSummaryResponse> overviewSummary(@Nullable UUID teamId) {
        boolean manager = accessScope.has(GlobalPermission.QUALIFICATIONS_MANAGE);
        Scope scope = accessScope.scopeOf(ScopedPermission.QUALIFICATIONS_READ).orElse(Scope.SELF);
        return manager || scope != Scope.SELF ? Optional.of(summary(teamId)) : Optional.empty();
    }

    /**
     * Active employees in scope (a page, by name; search q over name, number and email) against active types. Each
     * cell is the record of that type with the latest expiry.
     */
    @Transactional(readOnly = true)
    public QualificationMatrixResponse matrix(@Nullable UUID teamId, @Nullable String q, boolean allTypes,
                                              Pageable pageable) {
        EmployeeFilter scope = dashboardReadScope();
        Set<UUID> teamMembers = teamId == null ? null : teams.membersOf(List.of(teamId));
        Page<EmployeeInfo> people = employees.search(new EmployeeQuery(scope, teamMembers, true, q, null, null),
                pageable);
        List<QualificationType> activeTypes = types.findByActiveTrueOrderByNameAsc();
        Set<UUID> listedTypeIds;
        if (allTypes) {
            listedTypeIds = activeTypes.stream().map(QualificationType::getId).collect(Collectors.toSet());
        } else {
            Collection<Qualification> inScope = recordsOf(narrow(scope, null, teamId));
            listedTypeIds = inScope.stream().map(Qualification::getTypeId).collect(Collectors.toSet());
        }
        List<IdName> listedTypes = activeTypes.stream().filter(type -> listedTypeIds.contains(type.getId()))
                .map(QualificationMapper::ref).toList();
        Set<UUID> listed = listedTypes.stream().map(IdName::id).collect(Collectors.toSet());

        List<UUID> ids = people.getContent().stream().map(EmployeeInfo::id).toList();
        Map<UUID, List<Evaluated>> byEmployee = evaluate(ids.isEmpty() ? List.of() : qualifications.findByEmployeeIdIn(ids))
                .stream().filter(row -> listed.contains(row.type().getId()))
                .collect(Collectors.groupingBy(row -> row.employee().id()));
        Map<UUID, IdName> teamOf = teams.teamsOf(ids);
        List<QualificationMatrixRow> rows = new ArrayList<>();
        for (EmployeeInfo person : people.getContent()) {
            List<QualificationMatrixCell> cells = currentRecords(byEmployee.getOrDefault(person.id(), List.of()))
                    .stream()
                    .sorted(Comparator.comparing(row -> row.type().getName(), String.CASE_INSENSITIVE_ORDER))
                    .map(row -> new QualificationMatrixCell(row.type().getId(), row.status(),
                            row.qualification().getExpiresOn(), row.qualification().getId()))
                    .toList();
            rows.add(new QualificationMatrixRow(person.toRef(), teamOf.get(person.id()), cells));
        }
        return new QualificationMatrixResponse(listedTypes, rows, people.getNumber(), people.getSize(),
                people.getTotalElements(), people.getTotalPages());
    }

    @Transactional
    public QualificationResponse create(UUID employeeId, QualificationRequest request) {
        accessScope.require(GlobalPermission.QUALIFICATIONS_MANAGE);
        EmployeeInfo employee = employees.find(employeeId)
                .orElseThrow(() -> ApiException.notFound("Employee not found."));
        accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
        QualificationType type = requireType(request.typeId(), null);
        Qualification.Details details = validDetails(employeeId, request);
        Qualification qualification = qualifications.saveAndFlush(new Qualification(employeeId, details,
                accessScope.currentUserId(), clock.instant()));
        audit.record("QUALIFICATION_CREATED", "QUALIFICATION", qualification.getId(), employeeId, auditDetails(qualification));
        settleAlerts(employeeId, type.getId(), null);
        return Evaluated.of(qualification, type, employee, clock).toResponse(clock);
    }

    @Transactional
    public QualificationResponse update(UUID qualificationId, QualificationRequest request) {
        Qualification qualification = findManaged(qualificationId);
        QualificationTypeService.requireVersion(request.version());
        Versions.require(qualification.getVersion(), request.version());
        QualificationType type = requireType(request.typeId(), qualification.getTypeId());
        UUID typeBefore = qualification.getTypeId();
        LocalDate expiresBefore = qualification.getExpiresOn();
        qualification.update(validDetails(qualification.getEmployeeId(), request), clock.instant());
        qualifications.flush();
        audit.record("QUALIFICATION_UPDATED", "QUALIFICATION", qualification.getId(), qualification.getEmployeeId(),
                auditDetails(qualification));
        boolean changed = !typeBefore.equals(qualification.getTypeId())
                || !Objects.equals(expiresBefore, qualification.getExpiresOn());
        settleAlerts(qualification.getEmployeeId(), qualification.getTypeId(), changed ? qualification.getId() : null);
        return Evaluated.of(qualification, type, employees.get(qualification.getEmployeeId()), clock).toResponse(clock);
    }

    /** Deletes the record; the certificate stays in the employee's documents. */
    @Transactional
    public void delete(UUID qualificationId) {
        Qualification qualification = findManaged(qualificationId);
        qualifications.delete(qualification);
        qualifications.flush();
        audit.record("QUALIFICATION_DELETED", "QUALIFICATION", qualificationId, qualification.getEmployeeId(),
                Map.of("typeId", qualification.getTypeId()));
        settleAlerts(qualification.getEmployeeId(), qualification.getTypeId(), qualificationId);
    }

    /**
     * Closes the open dashboard alerts of a record whose type or expiry changed, or that was deleted
     * ({@code changedId}), and of the employee's other records of the type that are no longer the current one (a new
     * certificate supersedes the old one). The reminder job raises them again when the current record needs it.
     */
    private void settleAlerts(UUID employeeId, UUID typeId, @Nullable UUID changedId) {
        if (changedId != null) {
            events.publishEvent(new QualificationRenewed(changedId));
        }
        List<Evaluated> rows = evaluate(qualifications.findByEmployeeIdAndTypeId(employeeId, typeId));
        Set<UUID> current = currentRecords(rows).stream().map(row -> row.qualification().getId())
                .collect(Collectors.toSet());
        for (Evaluated row : rows) {
            UUID id = row.qualification().getId();
            if (!current.contains(id) && !id.equals(changedId)) {
                events.publishEvent(new QualificationRenewed(id));
            }
        }
    }

    /**
     * A record the caller may change: NOT_FOUND when it doesn't exist or the caller can't read it, FORBIDDEN when
     * they read it but don't manage qualifications.
     */
    private Qualification findManaged(UUID qualificationId) {
        Qualification qualification = qualifications.findById(qualificationId)
                .filter(found -> mayRead(found.getEmployeeId()))
                .orElseThrow(() -> ApiException.notFound("Qualification not found."));
        accessScope.require(GlobalPermission.QUALIFICATIONS_MANAGE);
        accessScope.require(ScopedPermission.EMPLOYEES_READ, qualification.getEmployeeId());
        return qualification;
    }

    /** An existing type; a new one (different from {@code currentTypeId}) must be active. */
    private QualificationType requireType(UUID typeId, @Nullable UUID currentTypeId) {
        QualificationType type = types.findById(typeId)
                .orElseThrow(() -> ApiException.invalidField("typeId", FieldErrorCode.INVALID));
        if (!type.isActive() && !typeId.equals(currentTypeId)) {
            throw ApiException.invalidField("typeId", FieldErrorCode.INVALID);
        }
        return type;
    }

    private Qualification.Details validDetails(UUID employeeId, QualificationRequest request) {
        if (request.expiresOn() != null && request.expiresOn().isBefore(request.issuedOn())) {
            throw ApiException.invalidField("expiresOn", FieldErrorCode.INVALID);
        }
        if (request.documentId() != null
                && !documents.isOwnedWithCategory(employeeId, request.documentId(), DocumentCategory.QUALIFICATION)) {
            throw ApiException.invalidField("documentId", FieldErrorCode.INVALID);
        }
        return new Qualification.Details(request.typeId(), request.issuedOn(), request.expiresOn(),
                blankToNull(request.certificateNumber()), blankToNull(request.issuer()), blankToNull(request.notes()),
                request.documentId());
    }

    /** Whether the caller may read the employee's qualifications (qualifications.read, or managing and employees.read). */
    boolean mayRead(UUID employeeId) {
        return accessScope.can(ScopedPermission.QUALIFICATIONS_READ, employeeId)
                || (accessScope.has(GlobalPermission.QUALIFICATIONS_MANAGE)
                && accessScope.can(ScopedPermission.EMPLOYEES_READ, employeeId));
    }

    /**
     * Employees whose records dashboard lists include: qualifications.read with team or all scope, widened for
     * managers by employees.read. FORBIDDEN for callers who read only their own (the app has /me).
     */
    EmployeeFilter dashboardReadScope() {
        Scope scope = accessScope.scopeOf(ScopedPermission.QUALIFICATIONS_READ).orElse(Scope.SELF);
        boolean manager = accessScope.has(GlobalPermission.QUALIFICATIONS_MANAGE);
        if (scope == Scope.SELF && !manager) {
            throw ApiException.forbidden();
        }
        EmployeeFilter read = scope == Scope.SELF ? EmployeeFilter.none()
                : accessScope.filterFor(ScopedPermission.QUALIFICATIONS_READ);
        if (!manager || read.all()) {
            return read;
        }
        EmployeeFilter employeesRead = accessScope.filterFor(ScopedPermission.EMPLOYEES_READ);
        if (employeesRead.all()) {
            return new EmployeeFilter(true, Set.of(), null);
        }
        Set<UUID> union = new HashSet<>(read.employeeIds());
        union.addAll(employeesRead.employeeIds());
        return new EmployeeFilter(false, union, null);
    }

    /** The scope narrowed to one employee or a team's members; null means "every employee". */
    private @Nullable Set<UUID> narrow(EmployeeFilter scope, @Nullable UUID employeeId, @Nullable UUID teamId) {
        Set<UUID> ids = null;
        if (employeeId != null) {
            ids = new HashSet<>(Set.of(employeeId));
        }
        if (teamId != null) {
            Set<UUID> members = teams.membersOf(List.of(teamId));
            if (ids == null) {
                ids = new HashSet<>(members);
            } else {
                ids.retainAll(members);
            }
        }
        if (scope.all()) {
            return ids;
        }
        if (ids == null) {
            return new HashSet<>(scope.employeeIds());
        }
        ids.removeIf(id -> !scope.allows(id));
        return ids;
    }

    /** Records in scope that pass the list filters, sorted. */
    private List<Evaluated> matching(EmployeeFilter scope, ListQuery query, Sort sort) {
        List<Evaluated> rows = evaluate(recordsOf(narrow(scope, query.employeeId(), query.teamId())));
        String needle = query.q() == null || query.q().isBlank() ? null : query.q().strip().toLowerCase(Locale.ROOT);
        return rows.stream()
                .filter(row -> query.typeId() == null || row.type().getId().equals(query.typeId()))
                .filter(row -> query.status() == null || row.status() == query.status())
                .filter(row -> needle == null || matches(row, needle))
                .sorted(comparator(sort))
                .toList();
    }

    private Collection<Qualification> recordsOf(@Nullable Set<UUID> employeeIds) {
        if (employeeIds == null) {
            return qualifications.findAll();
        }
        return employeeIds.isEmpty() ? List.of() : qualifications.findByEmployeeIdIn(employeeIds);
    }

    /** Records with their type, employee and status; records of unknown employees or types are left out. */
    private List<Evaluated> evaluate(Collection<Qualification> records) {
        if (records.isEmpty()) {
            return new ArrayList<>();
        }
        Map<UUID, QualificationType> typeById = types.findAllById(
                        records.stream().map(Qualification::getTypeId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(QualificationType::getId, Function.identity()));
        Map<UUID, EmployeeInfo> people = employees.findAll(
                records.stream().map(Qualification::getEmployeeId).collect(Collectors.toSet()));
        List<Evaluated> result = new ArrayList<>(records.size());
        for (Qualification record : records) {
            QualificationType type = typeById.get(record.getTypeId());
            EmployeeInfo employee = people.get(record.getEmployeeId());
            if (type != null && employee != null) {
                result.add(Evaluated.of(record, type, employee, clock));
            }
        }
        return result;
    }

    /**
     * Per active employee and active type the record with the latest expiry (no expiry counts as latest, then the
     * latest issue date).
     */
    static List<Evaluated> currentRecords(List<Evaluated> rows) {
        Map<String, Evaluated> current = new LinkedHashMap<>();
        for (Evaluated row : rows) {
            if (!row.employee().active() || !row.type().isActive()) {
                continue;
            }
            current.merge(row.employee().id() + ":" + row.type().getId(), row,
                    (a, b) -> CURRENT_FIRST.compare(a, b) <= 0 ? a : b);
        }
        return new ArrayList<>(current.values());
    }

    private static boolean matches(Evaluated row, String needle) {
        Qualification q = row.qualification();
        return contains(row.employee().displayName(), needle) || contains(row.employee().employeeNumber(), needle)
                || contains(row.type().getName(), needle) || contains(q.getCertificateNumber(), needle)
                || contains(q.getIssuer(), needle);
    }

    private static boolean contains(@Nullable String value, String needle) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
    }

    private static Comparator<Evaluated> comparator(Sort sort) {
        Comparator<Evaluated> result = null;
        for (Sort.Order order : sort) {
            Comparator<Evaluated> next = switch (order.getProperty()) {
                case "employee" -> direct(Comparator.comparing((Evaluated row) -> row.employee().lastName(),
                                String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(row -> row.employee().firstName(), String.CASE_INSENSITIVE_ORDER), order);
                case "type" -> direct(Comparator.comparing((Evaluated row) -> row.type().getName(),
                        String.CASE_INSENSITIVE_ORDER), order);
                default -> Comparator.comparing((Evaluated row) -> row.qualification().getExpiresOn(),
                        Comparator.nullsLast(order.isAscending() ? Comparator.<LocalDate>naturalOrder()
                                : Comparator.<LocalDate>reverseOrder()));
            };
            result = result == null ? next : result.thenComparing(next);
        }
        Comparator<Evaluated> stable = Comparator.comparing(row -> row.qualification().getId());
        return result == null ? stable : result.thenComparing(stable);
    }

    private static Comparator<Evaluated> direct(Comparator<Evaluated> comparator, Sort.Order order) {
        return order.isAscending() ? comparator : comparator.reversed();
    }

    private static Map<String, Object> auditDetails(Qualification qualification) {
        Map<String, Object> details = new HashMap<>();
        details.put("typeId", qualification.getTypeId());
        details.put("issuedOn", qualification.getIssuedOn().toString());
        if (qualification.getExpiresOn() != null) {
            details.put("expiresOn", qualification.getExpiresOn().toString());
        }
        if (qualification.getDocumentId() != null) {
            details.put("documentId", qualification.getDocumentId());
        }
        return details;
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
