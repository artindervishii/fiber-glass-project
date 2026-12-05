package com.fiberglassaa.briefings;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.briefings.BriefingFiles.AttachmentFile;
import com.fiberglassaa.briefings.BriefingMapper.Counts;
import com.fiberglassaa.briefings.api.BriefingAttachmentResponse;
import com.fiberglassaa.briefings.api.BriefingAudienceRequest;
import com.fiberglassaa.briefings.api.BriefingAudienceType;
import com.fiberglassaa.briefings.api.BriefingContactRequest;
import com.fiberglassaa.briefings.api.BriefingContactResponse;
import com.fiberglassaa.briefings.api.BriefingDetailResponse;
import com.fiberglassaa.briefings.api.BriefingDueDateRequest;
import com.fiberglassaa.briefings.api.BriefingQuestion;
import com.fiberglassaa.briefings.api.BriefingRecipientResponse;
import com.fiberglassaa.briefings.api.BriefingRecipientStatus;
import com.fiberglassaa.briefings.api.BriefingRecipientsRequest;
import com.fiberglassaa.briefings.api.BriefingRemindResponse;
import com.fiberglassaa.briefings.api.BriefingRequest;
import com.fiberglassaa.briefings.api.BriefingStatus;
import com.fiberglassaa.briefings.api.BriefingSummaryResponse;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.BriefingAssigned;
import com.fiberglassaa.common.events.BriefingReminderDue;
import com.fiberglassaa.common.events.BriefingSettled;
import com.fiberglassaa.reports.TableExports;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Safety briefings in the dashboard. Managers (briefings.manage) write, publish, remind, archive and copy them and
 * see every recipient. Readers (briefings.read) see published and archived briefings that reach someone in their
 * scope, with counts and recipient lists limited to that scope. Dates ("today", due dates) are company days.
 */
@Service
public class BriefingService {

    private static final UUID NO_ID = new UUID(0, 0);
    private static final Set<String> SORTABLE = Set.of("dueOn", "publishedAt", "title", "updatedAt", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "updatedAt");
    private static final Set<String> RECIPIENT_SORTABLE = Set.of("employee", "status", "confirmedAt");
    private static final Sort RECIPIENT_DEFAULT_SORT = Sort.by("employee");
    private static final Duration REMIND_INTERVAL = Duration.ofHours(1);
    private static final DateTimeFormatter PROOF_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", Locale.ROOT);
    private static final List<ReportColumn> PROOF_COLUMNS = List.of(
            new ReportColumn("employeeNumber", ReportColumnType.TEXT),
            new ReportColumn("employeeName", ReportColumnType.TEXT),
            new ReportColumn("team", ReportColumnType.TEXT),
            new ReportColumn("status", ReportColumnType.TEXT),
            new ReportColumn("confirmedAt", ReportColumnType.DATETIME),
            new ReportColumn("timeZone", ReportColumnType.TEXT),
            new ReportColumn("attempts", ReportColumnType.NUMBER));

    private final BriefingRepository briefings;
    private final BriefingRecipientRepository recipients;
    private final BriefingQuestions questions;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final BriefingFiles files;
    private final CompanySettingsService settings;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    BriefingService(BriefingRepository briefings, BriefingRecipientRepository recipients,
                    BriefingQuestions questions, EmployeeDirectory employees, TeamDirectory teams, BriefingFiles files,
                    CompanySettingsService settings, AccessScope accessScope, AuditService audit,
                    ApplicationEventPublisher events, Clock clock) {
        this.briefings = briefings;
        this.recipients = recipients;
        this.questions = questions;
        this.employees = employees;
        this.teams = teams;
        this.files = files;
        this.settings = settings;
        this.accessScope = accessScope;
        this.audit = audit;
        this.events = events;
        this.clock = clock;
    }

    /**
     * What the caller sees: managers everything; readers with ALL scope every recipient of published briefings;
     * team readers the members of their teams.
     */
    private record ReaderScope(boolean manager, boolean allRecipients, Set<UUID> employeeIds) {

        boolean includes(UUID employeeId) {
            return allRecipients || employeeIds.contains(employeeId);
        }

        /** For IN parameters: never empty. */
        Set<UUID> idsForQuery() {
            Set<UUID> ids = new HashSet<>(employeeIds);
            ids.add(NO_ID);
            return ids;
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<BriefingSummaryResponse> list(@Nullable BriefingStatus status, @Nullable String q,
                                                      boolean overdueOnly, Pageable pageable) {
        ReaderScope scope = readerScope();
        Set<BriefingStatus> statuses = scope.manager() ? EnumSet.allOf(BriefingStatus.class)
                : EnumSet.of(BriefingStatus.PUBLISHED, BriefingStatus.ARCHIVED);
        if (status != null) {
            statuses.retainAll(Set.of(status));
        }
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        if (statuses.isEmpty()) {
            return PageResponse.of(new PageImpl<>(List.of(), page, 0));
        }
        Page<Briefing> found = briefings.search(statuses, !scope.manager(), Search.containsPattern(q),
                scope.allRecipients(), scope.idsForQuery(), overdueOnly, companyToday(), page);
        List<Briefing> shown = found.getContent();
        Map<UUID, Counts> counts = counts(shown, scope);
        Map<UUID, EmployeeRef> authors = authors(shown);
        Set<UUID> withSuccessor = new HashSet<>(briefings.findPredecessorsAmong(idsOf(shown)));
        return PageResponse.of(found, briefing -> summary(briefing, counts, authors, withSuccessor));
    }

    @Transactional(readOnly = true)
    public BriefingDetailResponse get(UUID briefingId) {
        ReaderScope scope = readerScope();
        return detail(visible(briefingId, scope), scope);
    }

    @Transactional
    public BriefingDetailResponse create(BriefingRequest request) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = briefings.saveAndFlush(new Briefing(content(request), null, accessScope.currentUserId(),
                callerEmployeeId(), clock.instant()));
        audit.record("BRIEFING_CREATED", "BRIEFING", briefing.getId(), null, Map.of("title", briefing.getTitle()));
        return detail(briefing, managerScope());
    }

    /** Edits a draft; CONFLICT once it is published or when the version is outdated. */
    @Transactional
    public BriefingDetailResponse update(UUID briefingId, BriefingRequest request) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = find(briefingId);
        if (request.version() == null) {
            throw ApiException.invalidField("version", FieldErrorCode.REQUIRED);
        }
        Versions.require(briefing.getVersion(), request.version());
        requireStatus(briefing, BriefingStatus.DRAFT, "Only a draft can be edited.");
        briefing.edit(content(request), clock.instant());
        briefings.flush();
        audit.record("BRIEFING_UPDATED", "BRIEFING", briefingId, null, Map.of("title", briefing.getTitle()));
        return detail(briefing, managerScope());
    }

    /**
     * Moves the due date of a published briefing; the date-based reminders come again for the new date, and the
     * overdue alert closes (the new date is today or later).
     */
    @Transactional
    public BriefingDetailResponse changeDueDate(UUID briefingId, BriefingDueDateRequest request) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = find(briefingId);
        Versions.require(briefing.getVersion(), request.version());
        requireStatus(briefing, BriefingStatus.PUBLISHED, "Only a published briefing's due date can change.");
        requireNotPast(request.dueOn());
        LocalDate previous = briefing.getDueOn();
        briefing.changeDueDate(request.dueOn(), clock.instant());
        briefings.flush();
        recipients.resetDateReminders(briefingId);
        audit.record("BRIEFING_DUE_DATE_CHANGED", "BRIEFING", briefingId, null,
                Map.of("from", previous.toString(), "to", request.dueOn().toString()));
        events.publishEvent(new BriefingSettled(briefingId));
        return detail(briefing, managerScope());
    }

    /**
     * Publishes a draft: the audience's active employees become its recipients and get a notification.
     * VALIDATION_FAILED on audience when that is nobody, on dueOn when the date has passed.
     */
    @Transactional
    public BriefingDetailResponse publish(UUID briefingId) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = find(briefingId);
        requireStatus(briefing, BriefingStatus.DRAFT, "Only a draft can be published.");
        publishDraft(briefing);
        return detail(briefing, managerScope());
    }

    /** Publishes a draft for {@link #publish} and the automatic next round. */
    void publishDraft(Briefing briefing) {
        requireNotPast(briefing.getDueOn());
        Set<UUID> audience = audienceNow(briefing);
        if (audience.isEmpty()) {
            throw ApiException.invalidField("audience", FieldErrorCode.INVALID);
        }
        Instant now = clock.instant();
        recipients.saveAll(audience.stream().map(id -> new BriefingRecipient(briefing.getId(), id, now)).toList());
        briefing.publish(now);
        briefings.flush();
        audit.record("BRIEFING_PUBLISHED", "BRIEFING", briefing.getId(), null,
                Map.of("recipientCount", audience.size(), "dueOn", briefing.getDueOn().toString()));
        events.publishEvent(new BriefingAssigned(briefing.getId(), briefing.getTitle(), briefing.getDueOn(),
                List.copyOf(audience)));
    }

    /** Adds active employees to a published briefing (people who joined later); they are notified. */
    @Transactional
    public BriefingDetailResponse addRecipients(UUID briefingId, BriefingRecipientsRequest request) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = find(briefingId);
        requireStatus(briefing, BriefingStatus.PUBLISHED, "Recipients can only be added to a published briefing.");
        Set<UUID> wanted = new LinkedHashSet<>(request.employeeIds());
        Map<UUID, EmployeeInfo> people = employees.findAll(wanted);
        if (people.size() != wanted.size() || people.values().stream().anyMatch(person -> !person.active())) {
            throw ApiException.invalidField("employeeIds", FieldErrorCode.INVALID);
        }
        Set<UUID> existing = recipients.findByBriefingId(briefingId).stream().map(BriefingRecipient::getEmployeeId)
                .collect(Collectors.toSet());
        wanted.removeAll(existing);
        if (!wanted.isEmpty()) {
            Instant now = clock.instant();
            recipients.saveAll(wanted.stream().map(id -> new BriefingRecipient(briefingId, id, now)).toList());
            recipients.flush();
            audit.record("BRIEFING_RECIPIENTS_ADDED", "BRIEFING", briefingId, null, Map.of("count", wanted.size()));
            events.publishEvent(new BriefingAssigned(briefingId, briefing.getTitle(), briefing.getDueOn(),
                    List.copyOf(wanted)));
        }
        return detail(briefing, managerScope());
    }

    /**
     * Closes a draft or published briefing; nobody can confirm it any more and its overdue alert closes. Archiving
     * twice changes nothing.
     */
    @Transactional
    public BriefingDetailResponse archive(UUID briefingId) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = find(briefingId);
        if (briefing.getStatus() != BriefingStatus.ARCHIVED) {
            briefing.archive(clock.instant());
            briefings.flush();
            audit.record("BRIEFING_ARCHIVED", "BRIEFING", briefingId, null, Map.of());
            events.publishEvent(new BriefingSettled(briefingId));
        }
        return detail(briefing, managerScope());
    }

    /** Reminds the pending recipients now; CONFLICT within an hour of the last manual reminder. */
    @Transactional
    public BriefingRemindResponse remind(UUID briefingId) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing briefing = find(briefingId);
        requireStatus(briefing, BriefingStatus.PUBLISHED, "Only a published briefing can be reminded.");
        Instant now = clock.instant();
        if (briefings.markReminded(briefingId, now, now.minus(REMIND_INTERVAL)) == 0) {
            throw ApiException.conflict("A reminder was sent less than an hour ago.");
        }
        List<UUID> pending = recipients.findPendingEmployeeIds(briefingId);
        if (!pending.isEmpty()) {
            events.publishEvent(new BriefingReminderDue(briefingId, briefing.getTitle(), briefing.getDueOn(), pending,
                    "MANUAL:" + now.toEpochMilli()));
        }
        audit.record("BRIEFING_REMINDED", "BRIEFING", briefingId, null, Map.of("count", pending.size()));
        return new BriefingRemindResponse(pending.size());
    }

    /** A new draft with the same content, contact, audience, questions and attachment (a manual new round). */
    @Transactional
    public BriefingDetailResponse duplicate(UUID briefingId) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        Briefing source = find(briefingId);
        Briefing copy = briefings.saveAndFlush(new Briefing(source.content(), null, accessScope.currentUserId(),
                callerEmployeeId(), clock.instant()));
        audit.record("BRIEFING_DUPLICATED", "BRIEFING", copy.getId(), null, Map.of("sourceId", briefingId));
        return detail(copy, managerScope());
    }

    /**
     * Publishes the automatic next round of a repeating briefing: the same content, contact, audience definition,
     * questions and attachment, due {@code dueOn}, linked to its predecessor (a unique link, so it happens once) and
     * written by the predecessor's author. The audience is taken as it is now; with nobody in it nothing is
     * published and false is returned. Audited; the recipients are notified.
     */
    boolean publishNextRound(Briefing previous, LocalDate dueOn) {
        if (audienceNow(previous).isEmpty()) {
            return false;
        }
        Briefing.Content content = previous.content();
        Briefing.Content next = new Briefing.Content(content.title(), content.content(), content.contactEmployeeId(),
                content.contactName(), content.contactPhone(), content.audienceType(), content.teamIds(),
                content.employeeIds(), dueOn, content.repeatEveryMonths(), content.questionsJson(),
                content.attachmentId());
        Briefing round = briefings.saveAndFlush(new Briefing(next, previous.getId(), previous.getCreatedByUserId(),
                previous.getCreatedByEmployeeId(), clock.instant()));
        audit.record("BRIEFING_NEXT_ROUND_CREATED", "BRIEFING", round.getId(), null,
                Map.of("previousBriefingId", previous.getId().toString(), "dueOn", dueOn.toString()));
        publishDraft(round);
        return true;
    }

    /** Counts for the dashboard start page. */
    public record OverviewCounts(int overdueRecipients, int open) {
    }

    /**
     * For the dashboard start page, for managers and readers with TEAM or ALL scope (empty otherwise): pending
     * recipients of published briefings past their due date, and published briefings that still wait for someone.
     * Recipients count within the caller's scope; {@code teamMembers} narrows them further (null: no narrowing).
     */
    @Transactional(readOnly = true)
    public Optional<OverviewCounts> overviewCounts(@Nullable Set<UUID> teamMembers) {
        boolean manager = accessScope.has(GlobalPermission.BRIEFINGS_MANAGE);
        Scope scope = accessScope.scopeOf(ScopedPermission.BRIEFINGS_READ).orElse(Scope.SELF);
        if (!manager && scope == Scope.SELF) {
            return Optional.empty();
        }
        boolean all = manager || scope == Scope.ALL;
        Set<UUID> ids = new HashSet<>();
        if (!all) {
            ids.addAll(accessScope.filterFor(ScopedPermission.BRIEFINGS_READ).employeeIds());
        }
        if (teamMembers != null) {
            if (all) {
                ids.addAll(teamMembers);
            } else {
                ids.retainAll(teamMembers);
            }
            all = false;
        }
        ids.add(NO_ID);
        long overdue = recipients.countOverdue(BriefingStatus.PUBLISHED, companyToday(), all, ids);
        long open = recipients.countWithPending(BriefingStatus.PUBLISHED, all, ids);
        return Optional.of(new OverviewCounts(Math.toIntExact(overdue), Math.toIntExact(open)));
    }

    /**
     * Proof of instruction (§ 12 ArbSchG) of a published or archived briefing, as PDF (company name and logo, title,
     * content version, contact person, due date) or CSV: per recipient in the caller's scope name, number, team,
     * status, confirmation time in the employee's own time zone, and attempts. Managers see every recipient, team
     * readers their teams'. CONFLICT for a draft (nobody was instructed yet). Audited as an export.
     */
    @Transactional(readOnly = true)
    public TableExports.Table proof(UUID briefingId, ReportFormat format) {
        ReaderScope scope = readerScope();
        if (format == ReportFormat.XLSX) {
            throw ApiException.invalidField("format", FieldErrorCode.INVALID);
        }
        Briefing briefing = visible(briefingId, scope);
        Instant publishedAt = briefing.getPublishedAt();
        if (publishedAt == null) {
            throw ApiException.conflict("A draft has no recipients yet.");
        }
        List<BriefingRecipient> rows = recipients.findByBriefingId(briefingId).stream()
                .filter(row -> scope.includes(row.getEmployeeId())).toList();
        Map<UUID, EmployeeInfo> people = employees.findAll(rows.stream().map(BriefingRecipient::getEmployeeId)
                .collect(Collectors.toSet()));
        Map<UUID, IdName> teamOf = teams.teamsOf(people.keySet());
        List<BriefingRecipient> sorted = rows.stream().filter(row -> people.containsKey(row.getEmployeeId()))
                .sorted(Comparator.comparing((BriefingRecipient row) -> people.get(row.getEmployeeId()).lastName(),
                                String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(row -> people.get(row.getEmployeeId()).firstName(),
                                String.CASE_INSENSITIVE_ORDER))
                .toList();
        List<List<?>> table = new ArrayList<>(sorted.size());
        for (BriefingRecipient row : sorted) {
            EmployeeInfo person = people.get(row.getEmployeeId());
            IdName team = teamOf.get(person.id());
            Instant confirmedAt = row.getConfirmedAt();
            table.add(Arrays.asList(person.employeeNumber(), person.displayName(), team == null ? null : team.name(),
                    proofStatus(BriefingMapper.status(row), format),
                    confirmedAt == null ? null : PROOF_TIME.format(confirmedAt.atZone(person.timeZone())),
                    person.timeZone().getId(), row.getAttempts()));
        }
        audit.recordAccess("BRIEFING_PROOF_EXPORTED", "BRIEFING", briefingId, null,
                Map.of("format", format.name(), "recipientCount", table.size(), "scope",
                        scope.allRecipients() ? "ALL" : "TEAM"));
        ZoneId zone = companyZone();
        String fileName = "briefing-proof-" + publishedAt.atZone(zone).toLocalDate() + "."
                + TableExports.extension(format);
        return new TableExports.Table(fileName, format, "Proof of instruction: " + briefing.getTitle(),
                proofSubtitle(briefing, scope, zone), PROOF_COLUMNS, table);
    }

    /**
     * A recipient's status as the proof shows it: in words in the PDF, which people read, and as the enum value in the
     * CSV, which spreadsheets and imports read.
     */
    static String proofStatus(BriefingRecipientStatus status, ReportFormat format) {
        if (format != ReportFormat.PDF) {
            return status.name();
        }
        return switch (status) {
            case PENDING -> "Pending";
            case CONFIRMED -> "Confirmed";
        };
    }

    /** The PDF's line under the title: company, content version, contact person, due date, scope. */
    private String proofSubtitle(Briefing briefing, ReaderScope scope, ZoneId zone) {
        String contact = briefing.getContactName();
        if (contact == null && briefing.getContactEmployeeId() != null) {
            contact = employees.find(briefing.getContactEmployeeId()).map(EmployeeInfo::displayName).orElse(null);
        }
        StringBuilder line = new StringBuilder(settings.profile().companyName());
        line.append(" · Content version ").append(PROOF_TIME.format(briefing.getContentUpdatedAt().atZone(zone)))
                .append(" · Contact person ").append(contact == null ? "-" : contact);
        if (briefing.getContactPhone() != null) {
            line.append(" (").append(briefing.getContactPhone()).append(')');
        }
        line.append(" · Due ").append(briefing.getDueOn());
        if (!scope.allRecipients()) {
            line.append(" · Recipients in the caller's teams only");
        }
        return line.append(" · Created ").append(PROOF_TIME.format(clock.instant().atZone(zone))).append(' ')
                .append(zone.getId()).toString();
    }

    /** Recipients with their status, in the caller's scope, by name unless sorted by status or confirmedAt. */
    @Transactional(readOnly = true)
    public PageResponse<BriefingRecipientResponse> recipients(UUID briefingId,
                                                              @Nullable BriefingRecipientStatus status,
                                                              @Nullable UUID teamId, boolean overdueOnly,
                                                              @Nullable String q, Pageable pageable) {
        ReaderScope scope = readerScope();
        Briefing briefing = visible(briefingId, scope);
        Pageable page = Pagination.restrictSort(pageable, RECIPIENT_SORTABLE, RECIPIENT_DEFAULT_SORT);
        List<BriefingRecipient> rows = recipients.findByBriefingId(briefingId).stream()
                .filter(row -> scope.includes(row.getEmployeeId())).toList();
        Map<UUID, EmployeeInfo> people = employees.findAll(rows.stream().map(BriefingRecipient::getEmployeeId).toList());
        Set<UUID> teamMembers = teamId == null ? null : teams.membersOf(List.of(teamId));
        LocalDate today = companyToday();
        String needle = q == null || q.isBlank() ? null : q.strip().toLowerCase(Locale.ROOT);
        List<BriefingRecipient> matching = rows.stream()
                .filter(row -> people.containsKey(row.getEmployeeId()))
                .filter(row -> status == null || BriefingMapper.status(row) == status)
                .filter(row -> teamMembers == null || teamMembers.contains(row.getEmployeeId()))
                .filter(row -> !overdueOnly || BriefingMapper.overdue(briefing, row, today))
                .filter(row -> needle == null || matches(people.get(row.getEmployeeId()), needle))
                .sorted(recipientOrder(page.getSort(), people))
                .toList();
        int from = (int) Math.min(page.getOffset(), matching.size());
        int to = Math.min(from + page.getPageSize(), matching.size());
        List<BriefingRecipient> shown = matching.subList(from, to);
        Map<UUID, IdName> teamOf = teams.teamsOf(shown.stream().map(BriefingRecipient::getEmployeeId).toList());
        List<BriefingRecipientResponse> items = shown.stream()
                .map(row -> new BriefingRecipientResponse(people.get(row.getEmployeeId()).toRef(),
                        teamOf.get(row.getEmployeeId()), BriefingMapper.status(row),
                        BriefingMapper.overdue(briefing, row, today), row.getConfirmedAt(), row.getAttempts()))
                .toList();
        int totalPages = (matching.size() + page.getPageSize() - 1) / page.getPageSize();
        return new PageResponse<>(items, page.getPageNumber(), page.getPageSize(), matching.size(), totalPages);
    }

    /** Stores a PDF for briefings (briefings.manage). Only PDFs, at most the upload limit (10 MB). */
    @Transactional
    public BriefingAttachmentResponse uploadAttachment(MultipartFile file) {
        accessScope.require(GlobalPermission.BRIEFINGS_MANAGE);
        return files.upload(file);
    }

    /** The PDF of a briefing the caller may see (managers and readers); every download is audited. */
    @Transactional(readOnly = true)
    public AttachmentFile attachment(UUID briefingId) {
        ReaderScope scope = readerScope();
        return files.open(visible(briefingId, scope), scope.manager() ? "MANAGER" : "READER");
    }

    private ReaderScope readerScope() {
        boolean manager = accessScope.has(GlobalPermission.BRIEFINGS_MANAGE);
        Scope scope = accessScope.scopeOf(ScopedPermission.BRIEFINGS_READ).orElse(null);
        if (manager || scope == Scope.ALL) {
            return new ReaderScope(manager, true, Set.of());
        }
        if (scope == Scope.TEAM) {
            return new ReaderScope(false, false, accessScope.filterFor(ScopedPermission.BRIEFINGS_READ).employeeIds());
        }
        throw ApiException.forbidden();
    }

    private static ReaderScope managerScope() {
        return new ReaderScope(true, true, Set.of());
    }

    /**
     * A briefing the caller may see: managers any; readers those that were published (also once archived) and reach
     * their scope. A draft archived without being published stays with the managers.
     */
    private Briefing visible(UUID briefingId, ReaderScope scope) {
        Briefing briefing = find(briefingId);
        if (scope.manager()) {
            return briefing;
        }
        boolean shown = briefing.getPublishedAt() != null && (scope.allRecipients()
                || recipients.existsByBriefingIdAndEmployeeIdIn(briefingId, scope.idsForQuery()));
        if (!shown) {
            throw notFound();
        }
        return briefing;
    }

    private BriefingDetailResponse detail(Briefing briefing, ReaderScope scope) {
        Map<UUID, Counts> counts = counts(List.of(briefing), scope);
        Map<UUID, EmployeeRef> authors = authors(List.of(briefing));
        Set<UUID> withSuccessor = new HashSet<>(briefings.findPredecessorsAmong(List.of(briefing.getId())));
        BriefingSummaryResponse summary = summary(briefing, counts, authors, withSuccessor);
        EmployeeRef contactEmployee = briefing.getContactEmployeeId() == null ? null
                : employees.refs(List.of(briefing.getContactEmployeeId())).get(briefing.getContactEmployeeId());
        BriefingContactResponse contact = new BriefingContactResponse(contactEmployee, briefing.getContactName(),
                briefing.getContactPhone());
        List<IdName> audienceTeams = teams.refs(briefing.getTeamIds()).values().stream()
                .sorted(Comparator.comparing(IdName::name, String.CASE_INSENSITIVE_ORDER)).toList();
        List<EmployeeRef> audienceEmployees = employees.refs(briefing.getEmployeeIds()).values().stream()
                .sorted(Comparator.comparing(EmployeeRef::displayName, String.CASE_INSENSITIVE_ORDER)).toList();
        List<BriefingQuestion> questionList = questions.read(briefing.getQuestions()).stream()
                .map(question -> BriefingQuestions.toResponse(question, scope.manager())).toList();
        BriefingAttachment attachment = files.find(briefing.getAttachmentId()).orElse(null);
        return BriefingMapper.detail(summary, briefing, contact, audienceTeams, audienceEmployees, questionList,
                attachment);
    }

    private BriefingSummaryResponse summary(Briefing briefing, Map<UUID, Counts> counts,
                                            Map<UUID, EmployeeRef> authors, Set<UUID> withSuccessor) {
        LocalDate nextRound = briefing.getStatus() == BriefingStatus.PUBLISHED && !withSuccessor.contains(briefing.getId())
                ? BriefingSchedule.nextRoundOn(BriefingMapper.publishedOn(briefing, companyZone()),
                        briefing.getRepeatEveryMonths())
                : null;
        UUID author = briefing.getCreatedByEmployeeId();
        return BriefingMapper.summary(briefing, counts.getOrDefault(briefing.getId(), Counts.NONE),
                author == null ? null : authors.get(author), nextRound);
    }

    private Map<UUID, Counts> counts(List<Briefing> shown, ReaderScope scope) {
        Map<UUID, Briefing> byId = shown.stream().collect(Collectors.toMap(Briefing::getId, b -> b));
        Map<UUID, Counts> result = new HashMap<>();
        if (byId.isEmpty()) {
            return result;
        }
        LocalDate today = companyToday();
        for (Object[] row : recipients.countByBriefing(byId.keySet(), scope.allRecipients(), scope.idsForQuery())) {
            UUID id = (UUID) row[0];
            int total = ((Number) row[1]).intValue();
            int confirmed = ((Number) row[2]).intValue();
            Briefing briefing = byId.get(id);
            boolean late = briefing.getStatus() == BriefingStatus.PUBLISHED
                    && BriefingSchedule.overdue(false, briefing.getDueOn(), today);
            result.put(id, new Counts(total, confirmed, late ? total - confirmed : 0));
        }
        return result;
    }

    private Map<UUID, EmployeeRef> authors(List<Briefing> shown) {
        return employees.refs(shown.stream().map(Briefing::getCreatedByEmployeeId).filter(id -> id != null)
                .collect(Collectors.toSet()));
    }

    /** The audience's active employees now. */
    Set<UUID> audienceNow(Briefing briefing) {
        Collection<UUID> chosen = switch (briefing.getAudienceType()) {
            case ALL -> employees.activeEmployeeIds();
            case TEAMS -> briefing.getTeamIds().isEmpty() ? List.of() : teams.membersOf(briefing.getTeamIds());
            case EMPLOYEES -> briefing.getEmployeeIds();
        };
        if (briefing.getAudienceType() == BriefingAudienceType.ALL) {
            return new LinkedHashSet<>(chosen);
        }
        return employees.findAll(chosen).values().stream().filter(EmployeeInfo::active).map(EmployeeInfo::id)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    /** Checks a request and turns it into briefing content. */
    private Briefing.Content content(BriefingRequest request) {
        BriefingContactRequest contact = request.contactPerson();
        String contactName = blankToNull(contact.name());
        if (contact.employeeId() == null && contactName == null) {
            throw ApiException.invalidField("contactPerson", FieldErrorCode.REQUIRED);
        }
        if (contact.employeeId() != null && !employees.exists(contact.employeeId())) {
            throw ApiException.invalidField("contactPerson.employeeId", FieldErrorCode.INVALID);
        }
        BriefingAudienceRequest audience = request.audience();
        Set<UUID> teamIds = Set.of();
        Set<UUID> employeeIds = Set.of();
        if (audience.type() == BriefingAudienceType.TEAMS && audience.teamIds() != null) {
            teamIds = Set.copyOf(audience.teamIds());
            if (teams.refs(teamIds).size() != teamIds.size()) {
                throw ApiException.invalidField("audience.teamIds", FieldErrorCode.INVALID);
            }
        }
        if (audience.type() == BriefingAudienceType.EMPLOYEES && audience.employeeIds() != null) {
            employeeIds = Set.copyOf(audience.employeeIds());
            if (employees.findAll(employeeIds).size() != employeeIds.size()) {
                throw ApiException.invalidField("audience.employeeIds", FieldErrorCode.INVALID);
            }
        }
        UUID attachmentId = request.attachmentDocumentId();
        if (attachmentId != null && !files.exists(attachmentId)) {
            throw ApiException.invalidField("attachmentDocumentId", FieldErrorCode.INVALID);
        }
        String text = request.content().replace("\r\n", "\n").strip();
        return new Briefing.Content(request.title().strip(), text, contact.employeeId(), contactName,
                blankToNull(contact.phone()), audience.type(), teamIds, employeeIds, request.dueOn(),
                request.repeatEveryMonths(), questions.write(BriefingQuestions.fromRequest(request.questions())),
                attachmentId);
    }

    private Briefing find(UUID briefingId) {
        return briefings.findById(briefingId).orElseThrow(BriefingService::notFound);
    }

    private static void requireStatus(Briefing briefing, BriefingStatus status, String detail) {
        if (briefing.getStatus() != status) {
            throw ApiException.conflict(detail);
        }
    }

    private void requireNotPast(LocalDate dueOn) {
        if (dueOn.isBefore(companyToday())) {
            throw ApiException.invalidField("dueOn", FieldErrorCode.INVALID);
        }
    }

    private @Nullable UUID callerEmployeeId() {
        try {
            return accessScope.currentEmployeeId();
        } catch (ApiException noEmployee) {
            return null;
        }
    }

    ZoneId companyZone() {
        return ZoneId.of(settings.profile().defaultTimeZone());
    }

    LocalDate companyToday() {
        return LocalDate.now(clock.withZone(companyZone()));
    }

    private static List<UUID> idsOf(List<Briefing> shown) {
        List<UUID> ids = new ArrayList<>(shown.stream().map(Briefing::getId).toList());
        ids.add(NO_ID);
        return ids;
    }

    private static boolean matches(EmployeeInfo person, String needle) {
        return person.displayName().toLowerCase(Locale.ROOT).contains(needle)
                || person.employeeNumber().toLowerCase(Locale.ROOT).contains(needle);
    }

    private static Comparator<BriefingRecipient> recipientOrder(Sort sort, Map<UUID, EmployeeInfo> people) {
        Comparator<BriefingRecipient> byName = Comparator
                .comparing((BriefingRecipient row) -> people.get(row.getEmployeeId()).lastName(),
                        String.CASE_INSENSITIVE_ORDER)
                .thenComparing(row -> people.get(row.getEmployeeId()).firstName(), String.CASE_INSENSITIVE_ORDER);
        Comparator<BriefingRecipient> result = null;
        for (Sort.Order order : sort) {
            Comparator<BriefingRecipient> next = switch (order.getProperty()) {
                case "status" -> Comparator.comparing(BriefingMapper::status);
                case "confirmedAt" -> Comparator.comparing(BriefingRecipient::getConfirmedAt,
                        Comparator.nullsLast(Comparator.<Instant>naturalOrder()));
                default -> byName;
            };
            next = order.isAscending() ? next : next.reversed();
            result = result == null ? next : result.thenComparing(next);
        }
        return result == null ? byName : result.thenComparing(byName);
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static ApiException notFound() {
        return ApiException.notFound("Briefing not found.");
    }
}
