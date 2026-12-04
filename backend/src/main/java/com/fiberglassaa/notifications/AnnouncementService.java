package com.fiberglassaa.notifications;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.auth.AppContactService;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.AnnouncementPublished;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementAudiencePreview;
import com.fiberglassaa.notifications.api.AnnouncementAudienceRequest;
import com.fiberglassaa.notifications.api.AnnouncementAuthor;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.AnnouncementRecipientResponse;
import com.fiberglassaa.notifications.api.AnnouncementRecipientStatus;
import com.fiberglassaa.notifications.api.AnnouncementReminderResponse;
import com.fiberglassaa.notifications.api.AnnouncementResponse;
import com.fiberglassaa.notifications.api.AnnouncementStatus;
import com.fiberglassaa.notifications.api.CreateAnnouncementRequest;
import com.fiberglassaa.notifications.api.PublishedAnnouncementResponse;
import com.fiberglassaa.notifications.api.TargetScreen;
import com.fiberglassaa.notifications.api.UpdateAnnouncementRequest;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.JpaSort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Company announcements to every active employee, members of teams or chosen employees. An announcement is sent
 * now, scheduled or kept as a draft; the audience is resolved when it is sent and stored as it was then (the author
 * is not part of it). Only the audience can open it. Publishers reach whom they may see: with employees.read.all
 * everybody, with employees.read.team the teams they supervise and their members.
 */
@Service
public class AnnouncementService {

    private static final Logger log = LoggerFactory.getLogger(AnnouncementService.class);
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "publishedAt");
    /** The time an announcement is listed by: sent, scheduled for, or last saved (drafts). */
    private static final String LISTED_AT = "coalesce(a.publishedAt, a.scheduledFor, a.updatedAt)";
    private static final Instant EARLIEST = Instant.parse("1970-01-01T00:00:00Z");
    private static final Instant LATEST = Instant.parse("9999-12-31T00:00:00Z");
    private static final Sort BY_TEAM = Sort.by("team", "name");
    private static final Map<String, Comparator<AnnouncementRecipientResponse>> RECIPIENT_ORDER = Map.of(
            "name", Comparator.comparing(row -> row.employee().displayName(), String.CASE_INSENSITIVE_ORDER),
            "team", Comparator.comparing(row -> row.team() == null ? null : row.team().name(),
                    Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)),
            "status", Comparator.comparing(AnnouncementRecipientResponse::status));

    private final AnnouncementRepository announcements;
    private final AnnouncementConfirmationRepository confirmations;
    private final NotificationRepository notifications;
    private final NotificationCenter center;
    private final PushDeviceRepository devices;
    private final AppContactService appContacts;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final CompanySettingsService settings;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final Clock clock;

    AnnouncementService(AnnouncementRepository announcements, AnnouncementConfirmationRepository confirmations,
                        NotificationRepository notifications, NotificationCenter center, PushDeviceRepository devices,
                        AppContactService appContacts, EmployeeDirectory employees, TeamDirectory teams,
                        CompanySettingsService settings, AccessScope accessScope, CurrentUserProvider currentUser,
                        ApplicationEventPublisher events, AuditService audit, Clock clock) {
        this.announcements = announcements;
        this.confirmations = confirmations;
        this.notifications = notifications;
        this.center = center;
        this.devices = devices;
        this.appContacts = appContacts;
        this.employees = employees;
        this.teams = teams;
        this.settings = settings;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.events = events;
        this.audit = audit;
        this.clock = clock;
    }

    /** What a create or edit request asks for, whichever of the two it is. */
    private record Fields(String title, @Nullable String body, AnnouncementAudience audience,
                          @Nullable List<UUID> teamIds, @Nullable List<UUID> employeeIds,
                          @Nullable Instant eventStartsAt, @Nullable Instant eventEndsAt,
                          @Nullable String locationName, @Nullable String locationAddress,
                          @Nullable Boolean confirmationRequested, @Nullable AnnouncementPriority priority) {
    }

    /** Filters of the history; absent ones don't filter. {@code from} and {@code to} are company-time-zone days. */
    public record HistoryQuery(@Nullable Set<AnnouncementStatus> statuses, @Nullable AnnouncementAudience audience,
                               @Nullable UUID teamId, @Nullable AnnouncementPriority priority,
                               @Nullable LocalDate from, @Nullable LocalDate to, @Nullable String search) {
    }

    /** A new announcement: sent now (status absent or SENT), scheduled, or saved as a draft. */
    @Transactional
    public PublishedAnnouncementResponse create(CreateAnnouncementRequest request) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        AnnouncementStatus target = request.status() == null ? AnnouncementStatus.SENT : request.status();
        Instant now = clock.instant();
        AnnouncementContent content = content(new Fields(request.title(), request.body(), request.audience(),
                request.teamIds(), request.employeeIds(), request.eventStartsAt(), request.eventEndsAt(),
                request.locationName(), request.locationAddress(), request.confirmationRequested(),
                request.priority()), target);
        Instant scheduledFor = scheduleTime(target, request.scheduledFor(), null, now);
        CurrentUser user = currentUser.current();
        Announcement announcement = announcements.save(new Announcement(content, user.userId(), user.employeeId(), now));
        if (target == AnnouncementStatus.DRAFT) {
            audit.record("ANNOUNCEMENT_DRAFT_SAVED", "ANNOUNCEMENT", announcement.getId(), null, Map.of());
        }
        moveTo(announcement, target, scheduledFor, now);
        announcements.flush();
        return managed(announcement);
    }

    /**
     * Edits a draft or scheduled announcement and, with {@code status}, turns it into a draft, (re)schedules or
     * sends it. CONFLICT once it was sent or when the version is outdated.
     */
    @Transactional
    public PublishedAnnouncementResponse update(UUID announcementId, UpdateAnnouncementRequest request) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Announcement announcement = lockUnsent(announcementId);
        Versions.require(announcement.getVersion(), request.version());
        AnnouncementStatus target = request.status() == null ? announcement.getStatus() : request.status();
        Instant now = clock.instant();
        AnnouncementContent content = content(new Fields(request.title(), request.body(), request.audience(),
                request.teamIds(), request.employeeIds(), request.eventStartsAt(), request.eventEndsAt(),
                request.locationName(), request.locationAddress(), request.confirmationRequested(),
                request.priority()), target);
        Instant scheduledFor = scheduleTime(target, request.scheduledFor(), announcement.getScheduledFor(), now);
        CurrentUser user = currentUser.current();
        announcement.edit(content, user.userId(), user.employeeId(), now);
        if (target == AnnouncementStatus.DRAFT) {
            audit.record("ANNOUNCEMENT_DRAFT_SAVED", "ANNOUNCEMENT", announcement.getId(), null, Map.of());
        }
        moveTo(announcement, target, scheduledFor, now);
        announcements.flush();
        return managed(announcement);
    }

    /** A scheduled announcement goes back to the drafts. CONFLICT unless it is scheduled. */
    @Transactional
    public PublishedAnnouncementResponse cancel(UUID announcementId) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Announcement announcement = lockUnsent(announcementId);
        if (announcement.getStatus() != AnnouncementStatus.SCHEDULED) {
            throw ApiException.conflict("Only a scheduled announcement can be cancelled.");
        }
        announcement.unschedule(clock.instant());
        audit.record("ANNOUNCEMENT_CANCELLED", "ANNOUNCEMENT", announcement.getId(), null, Map.of());
        announcements.flush();
        return managed(announcement);
    }

    /** Deletes a draft or scheduled announcement. CONFLICT once it was sent: sent announcements stay. */
    @Transactional
    public void delete(UUID announcementId) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Announcement announcement = lockUnsent(announcementId);
        AnnouncementStatus status = announcement.getStatus();
        announcements.delete(announcement);
        audit.record("ANNOUNCEMENT_DELETED", "ANNOUNCEMENT", announcementId, null, Map.of("status", status));
    }

    /**
     * Sends scheduled announcements that are due, oldest first; returns how many. Runs in the caller's transaction,
     * which holds their row locks until it commits.
     */
    int sendDue(int limit) {
        Instant now = clock.instant();
        List<Announcement> due = announcements.lockDue(now, limit);
        for (Announcement announcement : due) {
            send(announcement, now);
            log.info("Scheduled announcement {} sent to {} recipients", announcement.getId(),
                    announcement.getRecipientCount());
        }
        return due.size();
    }

    /** Who the audience would reach if it were sent now: recipients, phones registered for push, not seen today. */
    @Transactional(readOnly = true)
    public AnnouncementAudiencePreview previewAudience(AnnouncementAudienceRequest request) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        AnnouncementContent content = content(new Fields("preview", null, request.audience(), request.teamIds(),
                request.employeeIds(), null, null, null, null, null, null), AnnouncementStatus.DRAFT);
        Set<UUID> recipients = recipients(content.audience(), teamIds(content.teams()), content.employeeIds(),
                currentUser.current().employeeId(), new ActiveEmployees());
        if (recipients.isEmpty()) {
            return new AnnouncementAudiencePreview(0, 0, 0);
        }
        int reachable = (int) devices.findByEmployeeIdInAndPushTokenIsNotNull(recipients).stream()
                .map(PushDevice::getEmployeeId).distinct().count();
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        Instant startOfToday = LocalDate.now(clock.withZone(zone)).atStartOfDay(zone).toInstant();
        Map<UUID, Instant> contact = lastContact(employees.findAll(recipients).values());
        int notSeenToday = (int) recipients.stream()
                .filter(id -> contact.get(id) == null || contact.get(id).isBefore(startOfToday)).count();
        return new AnnouncementAudiencePreview(recipients.size(), reachable, notSeenToday);
    }

    /** An announcement the caller received; NOT_FOUND for everyone outside its audience. */
    @Transactional(readOnly = true)
    public AnnouncementResponse getMine(UUID announcementId) {
        UUID me = accessScope.currentEmployeeId();
        if (!announcements.isRecipient(announcementId, me)) {
            throw ApiException.notFound("Announcement not found.");
        }
        Instant confirmedAt = confirmations.findOne(announcementId, me).stream()
                .map(AnnouncementConfirmation::getConfirmedAt).findFirst().orElse(null);
        Announcement announcement = announcements.findById(announcementId).orElseThrow();
        EmployeeInfo author = announcement.getPublishedByEmployeeId() == null ? null
                : employees.find(announcement.getPublishedByEmployeeId()).orElse(null);
        return new AnnouncementResponse(announcement.getId(), announcement.getTitle(), announcement.getBody(),
                announcement.getAudience(), teamsOf(announcement),
                Objects.requireNonNull(announcement.getPublishedAt(), "Recipients exist only once it is sent"),
                author == null ? null : author.displayName(), author == null ? null : author.jobTitle(),
                announcement.getEventStartsAt(), announcement.getEventEndsAt(), announcement.getLocationName(),
                announcement.getLocationAddress(), announcement.isConfirmationRequested(), confirmedAt,
                announcement.getPriority());
    }

    /**
     * The caller confirms that they have read an announcement that asks for it, which also marks its
     * notification as read. Confirming again keeps the first time. NOT_FOUND outside the audience; CONFLICT when
     * no confirmation was requested.
     */
    @Transactional
    public void confirm(UUID announcementId) {
        UUID me = accessScope.currentEmployeeId();
        if (!announcements.isRecipient(announcementId, me)) {
            throw ApiException.notFound("Announcement not found.");
        }
        if (!announcements.findById(announcementId).orElseThrow().isConfirmationRequested()) {
            throw ApiException.conflict("This announcement does not ask for a confirmation.");
        }
        Instant now = clock.instant();
        if (confirmations.confirm(announcementId, me, now) == 1) {
            notifications.markTargetRead(me, TargetScreen.ANNOUNCEMENT, announcementId, now);
            audit.record("ANNOUNCEMENT_CONFIRMED", "ANNOUNCEMENT", announcementId, me, Map.of());
        }
    }

    /**
     * Each recipient's delivery and read status, by team and name unless sorted by name, team or status.
     * Optional filters: statuses and the recipient's current team; empty before it is sent. Needs
     * announcements.publish.
     */
    @Transactional(readOnly = true)
    public PageResponse<AnnouncementRecipientResponse> recipients(UUID announcementId,
                                                                  @Nullable Set<AnnouncementRecipientStatus> statuses,
                                                                  @Nullable UUID teamId, Pageable pageable) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Pageable page = Pagination.restrictSort(pageable, RECIPIENT_ORDER.keySet(), BY_TEAM);
        Announcement announcement = announcements.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found."));
        Instant publishedAt = announcement.getPublishedAt();
        if (publishedAt == null) {
            return PageResponse.of(new PageImpl<>(List.<AnnouncementRecipientResponse>of(), page, 0));
        }
        List<UUID> recipientIds = announcements.findRecipientIds(announcementId);
        Map<UUID, EmployeeInfo> people = employees.findAll(recipientIds);
        Map<UUID, IdName> teamOf = teams.teamsOf(recipientIds);
        Map<UUID, Instant> readAt = new HashMap<>();
        for (Notification notification : notifications.findByTargets(TargetScreen.ANNOUNCEMENT, List.of(announcementId))) {
            if (notification.getReadAt() != null) {
                readAt.put(notification.getEmployeeId(), notification.getReadAt());
            }
        }
        Map<UUID, Instant> confirmedAt = confirmations.findByAnnouncementIds(List.of(announcementId)).stream()
                .collect(Collectors.toMap(AnnouncementConfirmation::getEmployeeId,
                        AnnouncementConfirmation::getConfirmedAt));
        Map<UUID, Instant> contact = lastContact(people.values());
        List<AnnouncementRecipientResponse> rows = new ArrayList<>();
        for (UUID recipient : recipientIds) {
            EmployeeInfo person = people.get(recipient);
            if (person == null) {
                continue;
            }
            IdName team = teamOf.get(recipient);
            if (teamId != null && (team == null || !team.id().equals(teamId))) {
                continue;
            }
            AnnouncementRecipientStatus status = AnnouncementDelivery.status(publishedAt,
                    readAt.get(recipient), confirmedAt.get(recipient), contact.get(recipient));
            if (statuses != null && !statuses.isEmpty() && !statuses.contains(status)) {
                continue;
            }
            rows.add(new AnnouncementRecipientResponse(person.toRef(), team, status, readAt.get(recipient),
                    confirmedAt.get(recipient), contact.get(recipient)));
        }
        rows.sort(order(page.getSort()));
        int from = (int) Math.min(page.getOffset(), rows.size());
        int to = Math.min(rows.size(), from + page.getPageSize());
        return PageResponse.of(new PageImpl<>(rows.subList(from, to), page, rows.size()));
    }

    /**
     * Pushes the announcement again to the recipients who have not read it, or not confirmed it when that was
     * requested. Only active employees are reminded; the in-app notification stays as it is. CONFLICT before it was
     * sent. Needs announcements.publish.
     */
    @Transactional
    public AnnouncementReminderResponse remind(UUID announcementId) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Announcement announcement = announcements.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found."));
        if (announcement.getStatus() != AnnouncementStatus.SENT) {
            throw ApiException.conflict("The announcement has not been sent yet.");
        }
        Set<UUID> done = announcement.isConfirmationRequested()
                ? confirmations.findByAnnouncementIds(List.of(announcementId)).stream()
                        .map(AnnouncementConfirmation::getEmployeeId).collect(Collectors.toSet())
                : new HashSet<>();
        List<Notification> pending = new ArrayList<>();
        for (Notification notification : notifications.findByTargets(TargetScreen.ANNOUNCEMENT, List.of(announcementId))) {
            boolean finished = announcement.isConfirmationRequested() ? done.contains(notification.getEmployeeId())
                    : notification.getReadAt() != null;
            if (!finished) {
                pending.add(notification);
            }
        }
        Set<UUID> active = employees.findAll(pending.stream().map(Notification::getEmployeeId).toList()).values()
                .stream().filter(EmployeeInfo::active).map(EmployeeInfo::id).collect(Collectors.toSet());
        pending.removeIf(notification -> !active.contains(notification.getEmployeeId()));
        if (pending.isEmpty()) {
            return new AnnouncementReminderResponse(0, null);
        }
        Instant now = clock.instant();
        center.pushAgain(pending, announcement.getAudience() == AnnouncementAudience.TEAMS ? PushKind.TEAM_UPDATE
                : PushKind.ANNOUNCEMENT);
        announcement.reminded(now);
        audit.record("ANNOUNCEMENT_REMINDER_SENT", "ANNOUNCEMENT", announcementId, null,
                Map.of("remindedCount", pending.size()));
        return new AnnouncementReminderResponse(pending.size(), now);
    }

    /**
     * Announcements in every status, newest first by the time they are listed with: sent, scheduled for, or last
     * saved (drafts). Sort: publishedAt (that time). Needs announcements.publish.
     */
    @Transactional(readOnly = true)
    public PageResponse<PublishedAnnouncementResponse> history(HistoryQuery query, Pageable pageable) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Pageable page = Pagination.restrictSort(pageable, Set.of("publishedAt"), NEWEST_FIRST);
        Sort.Direction direction = Optional.ofNullable(page.getSort().getOrderFor("publishedAt"))
                .map(Sort.Order::getDirection).orElse(Sort.Direction.DESC);
        if (query.from() != null && query.to() != null && query.to().isBefore(query.from())) {
            throw ApiException.invalidField("to", FieldErrorCode.INVALID);
        }
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        Instant from = query.from() == null ? EARLIEST : query.from().atStartOfDay(zone).toInstant();
        Instant to = query.to() == null ? LATEST : query.to().plusDays(1).atStartOfDay(zone).toInstant();
        Set<AnnouncementStatus> statuses = query.statuses() == null || query.statuses().isEmpty()
                ? EnumSet.allOf(AnnouncementStatus.class) : query.statuses();
        Page<Announcement> result = announcements.search(statuses, query.audience(), query.priority(), query.teamId(),
                from, to, Search.containsPattern(query.search()), PageRequest.of(page.getPageNumber(),
                        page.getPageSize(), JpaSort.unsafe(direction, LISTED_AT).andUnsafe(direction, "a.id")));
        return PageResponse.of(new PageImpl<>(managed(result.getContent()), page, result.getTotalElements()));
    }

    /** One announcement in any status with its counts; NOT_FOUND when unknown. Needs announcements.publish. */
    @Transactional(readOnly = true)
    public PublishedAnnouncementResponse getPublished(UUID announcementId) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        return managed(announcements.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found.")));
    }

    private Announcement lockUnsent(UUID announcementId) {
        Announcement announcement = announcements.lockById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found."));
        if (announcement.getStatus() == AnnouncementStatus.SENT) {
            throw ApiException.conflict("The announcement has been sent.");
        }
        // Whoever changes it must reach its audience as it stands, like the one who wrote it.
        requireReach(announcement.getAudience(), teamIds(announcement.getTeams()), announcement.getEmployeeIds());
        return announcement;
    }

    private void moveTo(Announcement announcement, AnnouncementStatus target, @Nullable Instant scheduledFor,
                        Instant now) {
        switch (target) {
            case DRAFT -> {
                if (announcement.getStatus() == AnnouncementStatus.SCHEDULED) {
                    announcement.unschedule(now);
                }
            }
            case SCHEDULED -> {
                Instant at = Objects.requireNonNull(scheduledFor, "Checked by scheduleTime");
                announcement.schedule(at, now);
                audit.record("ANNOUNCEMENT_SCHEDULED", "ANNOUNCEMENT", announcement.getId(), null,
                        Map.of("scheduledFor", at));
            }
            case SENT -> send(announcement, now);
        }
    }

    /** Fixes the recipients (active employees of the audience now, without the author) and lets them know. */
    private void send(Announcement announcement, Instant now) {
        List<UUID> teamIds = teamIds(announcement.getTeams());
        Set<UUID> recipients = recipients(announcement.getAudience(), teamIds, announcement.getEmployeeIds(),
                announcement.getPublishedByEmployeeId(), new ActiveEmployees());
        Map<UUID, IdName> current = teams.refs(teamIds);
        List<AnnouncementTeam> asSent = announcement.getTeams().stream()
                .map(team -> new AnnouncementTeam(team.getTeamId(), current.containsKey(team.getTeamId())
                        ? current.get(team.getTeamId()).name() : team.getName()))
                .toList();
        announcement.send(asSent, recipients, now);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("audience", announcement.getAudience());
        details.put("teamIds", teamIds);
        details.put("employeeIds", List.copyOf(announcement.getEmployeeIds()));
        details.put("recipientCount", announcement.getRecipientCount());
        details.put("confirmationRequested", announcement.isConfirmationRequested());
        details.put("priority", announcement.getPriority());
        audit.record("ANNOUNCEMENT_PUBLISHED", "ANNOUNCEMENT", announcement.getId(), null, details);
        events.publishEvent(new AnnouncementPublished(announcement.getId()));
    }

    /**
     * Checks a request: the body and the audience's teams or employees may be missing only in a draft; teams must
     * exist and, unless it is a draft, have members; employees must exist and be active. The caller must reach the
     * audience.
     */
    private AnnouncementContent content(Fields fields, AnnouncementStatus target) {
        boolean draft = target == AnnouncementStatus.DRAFT;
        String body = fields.body() == null ? "" : fields.body().strip();
        if (body.isEmpty() && !draft) {
            throw ApiException.invalidField("body", FieldErrorCode.REQUIRED);
        }
        if (fields.eventEndsAt() != null
                && (fields.eventStartsAt() == null || fields.eventEndsAt().isBefore(fields.eventStartsAt()))) {
            throw ApiException.invalidField("eventEndsAt", FieldErrorCode.INVALID);
        }
        List<UUID> teamIds = distinct(fields.teamIds());
        List<UUID> employeeIds = distinct(fields.employeeIds());
        AnnouncementAudience audience = fields.audience();
        if (audience != AnnouncementAudience.TEAMS && !teamIds.isEmpty()) {
            throw ApiException.invalidField("teamIds", FieldErrorCode.NOT_ALLOWED);
        }
        if (audience != AnnouncementAudience.EMPLOYEES && !employeeIds.isEmpty()) {
            throw ApiException.invalidField("employeeIds", FieldErrorCode.NOT_ALLOWED);
        }
        List<AnnouncementTeam> targetTeams = List.of();
        if (audience == AnnouncementAudience.TEAMS) {
            if (teamIds.isEmpty() && !draft) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.REQUIRED);
            }
            Map<UUID, IdName> known = teams.refs(teamIds);
            Set<UUID> teamsWithMembers = teams.teamsOf(teams.membersOf(teamIds)).values().stream().map(IdName::id)
                    .collect(Collectors.toSet());
            // Unknown teams are refused, and teams without members once it goes out: it would reach nobody there.
            if (!known.keySet().containsAll(teamIds) || (!draft && !teamsWithMembers.containsAll(teamIds))) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.NOT_ALLOWED);
            }
            targetTeams = teamIds.stream().map(id -> new AnnouncementTeam(id, known.get(id).name())).toList();
        }
        if (audience == AnnouncementAudience.EMPLOYEES) {
            if (employeeIds.isEmpty() && !draft) {
                throw ApiException.invalidField("employeeIds", FieldErrorCode.REQUIRED);
            }
            Map<UUID, EmployeeInfo> people = employees.findAll(employeeIds);
            if (!people.keySet().containsAll(employeeIds) || !people.values().stream().allMatch(EmployeeInfo::active)) {
                throw ApiException.invalidField("employeeIds", FieldErrorCode.NOT_ALLOWED);
            }
        }
        requireReach(audience, teamIds, employeeIds);
        return new AnnouncementContent(fields.title().strip(), body, audience, targetTeams, Set.copyOf(employeeIds),
                fields.priority() == null ? AnnouncementPriority.IMPORTANT : fields.priority(),
                Boolean.TRUE.equals(fields.confirmationRequested()), fields.eventStartsAt(), fields.eventEndsAt(),
                blankToNull(fields.locationName()), blankToNull(fields.locationAddress()));
    }

    /**
     * FORBIDDEN unless the caller may reach the audience: everybody with employees.read.all; with
     * employees.read.team only teams they supervise and those teams' members.
     */
    private void requireReach(AnnouncementAudience audience, Collection<UUID> teamIds, Collection<UUID> employeeIds) {
        Optional<Scope> scope = accessScope.scopeOf(ScopedPermission.EMPLOYEES_READ);
        if (scope.isPresent() && scope.get() == Scope.ALL) {
            return;
        }
        switch (audience) {
            case ALL -> throw ApiException.forbidden();
            case TEAMS -> {
                UUID me = currentUser.current().employeeId();
                if (scope.isEmpty() || scope.get() != Scope.TEAM || me == null) {
                    throw ApiException.forbidden();
                }
                Set<UUID> supervised = teams.teamsSupervisedBy(me).stream().map(IdName::id).collect(Collectors.toSet());
                if (!supervised.containsAll(teamIds)) {
                    throw ApiException.forbidden();
                }
            }
            case EMPLOYEES -> {
                for (UUID employeeId : employeeIds) {
                    accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
                }
            }
        }
    }

    private static @Nullable Instant scheduleTime(AnnouncementStatus target, @Nullable Instant requested,
                                                  @Nullable Instant current, Instant now) {
        if (target != AnnouncementStatus.SCHEDULED) {
            if (requested != null) {
                throw ApiException.invalidField("scheduledFor", FieldErrorCode.NOT_ALLOWED);
            }
            return null;
        }
        if (requested == null) {
            if (current == null) {
                throw ApiException.invalidField("scheduledFor", FieldErrorCode.REQUIRED);
            }
            return current;
        }
        if (!requested.isAfter(now)) {
            throw ApiException.invalidField("scheduledFor", FieldErrorCode.TOO_SMALL);
        }
        return requested;
    }

    /** Active employees, loaded once per request for audience ALL. */
    private final class ActiveEmployees {

        private @Nullable Set<UUID> ids;

        Set<UUID> all() {
            Set<UUID> loaded = ids;
            if (loaded == null) {
                loaded = Set.copyOf(employees.activeEmployeeIds());
                ids = loaded;
            }
            return loaded;
        }
    }

    /** Active employees the audience reaches now, without the author. */
    private Set<UUID> recipients(AnnouncementAudience audience, Collection<UUID> teamIds,
                                 Collection<UUID> employeeIds, @Nullable UUID author, ActiveEmployees active) {
        Set<UUID> chosen = switch (audience) {
            case ALL -> new HashSet<>(active.all());
            case TEAMS -> teamIds.isEmpty() ? new HashSet<>() : new HashSet<>(teams.membersOf(teamIds));
            case EMPLOYEES -> new HashSet<>(employeeIds);
        };
        if (audience != AnnouncementAudience.ALL && !chosen.isEmpty()) {
            chosen = employees.findAll(chosen).values().stream().filter(EmployeeInfo::active).map(EmployeeInfo::id)
                    .collect(Collectors.toCollection(HashSet::new));
        }
        if (author != null) {
            chosen.remove(author);
        }
        return chosen;
    }

    private PublishedAnnouncementResponse managed(Announcement announcement) {
        return managed(List.of(announcement)).getFirst();
    }

    private List<PublishedAnnouncementResponse> managed(List<Announcement> page) {
        if (page.isEmpty()) {
            return List.of();
        }
        List<UUID> sentIds = page.stream().filter(a -> a.getStatus() == AnnouncementStatus.SENT)
                .map(Announcement::getId).toList();
        Map<UUID, Integer> reads = new HashMap<>();
        Delivery delivery = new Delivery(Map.of(), Map.of(), Map.of(), Map.of());
        if (!sentIds.isEmpty()) {
            for (Object[] row : notifications.countReadByTarget(TargetScreen.ANNOUNCEMENT, sentIds)) {
                reads.put((UUID) row[0], ((Number) row[1]).intValue());
            }
            delivery = delivery(sentIds);
        }
        Map<UUID, EmployeeInfo> authors = employees.findAll(page.stream()
                .map(Announcement::getPublishedByEmployeeId).filter(Objects::nonNull).collect(Collectors.toSet()));
        Set<UUID> chosenIds = page.stream().flatMap(a -> a.getEmployeeIds().stream()).collect(Collectors.toSet());
        Map<UUID, EmployeeRef> chosen = chosenIds.isEmpty() ? Map.of() : employees.refs(chosenIds);
        ActiveEmployees active = new ActiveEmployees();
        List<PublishedAnnouncementResponse> rows = new ArrayList<>();
        for (Announcement announcement : page) {
            boolean sent = announcement.getStatus() == AnnouncementStatus.SENT;
            EmployeeInfo author = announcement.getPublishedByEmployeeId() == null ? null
                    : authors.get(announcement.getPublishedByEmployeeId());
            List<EmployeeRef> employeeRefs = announcement.getEmployeeIds().stream().map(chosen::get)
                    .filter(Objects::nonNull)
                    .sorted(Comparator.comparing(EmployeeRef::displayName, String.CASE_INSENSITIVE_ORDER)).toList();
            int recipientCount = sent ? announcement.getRecipientCount()
                    : recipients(announcement.getAudience(), teamIds(announcement.getTeams()),
                            announcement.getEmployeeIds(), announcement.getPublishedByEmployeeId(), active).size();
            rows.add(new PublishedAnnouncementResponse(announcement.getId(), announcement.getStatus(),
                    announcement.getTitle(), announcement.getBody(), announcement.getAudience(), teamsOf(announcement),
                    employeeRefs, announcement.getPriority(), announcement.getScheduledFor(),
                    announcement.getPublishedAt(),
                    new AnnouncementAuthor(announcement.getPublishedByUserId(), announcement.getPublishedByEmployeeId(),
                            author == null ? null : author.displayName(), author == null ? null : author.jobTitle()),
                    announcement.getEventStartsAt(), announcement.getEventEndsAt(), announcement.getLocationName(),
                    announcement.getLocationAddress(), recipientCount, reads.getOrDefault(announcement.getId(), 0),
                    announcement.isConfirmationRequested(), sent ? delivery.delivered(announcement) : 0,
                    sent ? delivery.confirmed(announcement) : 0, announcement.getLastRemindedAt(),
                    announcement.getCreatedAt(), announcement.getUpdatedAt(), announcement.getVersion()));
        }
        return rows;
    }

    /** Recipients, readers, confirmations and app contact for the given sent announcements, for their counts. */
    private Delivery delivery(Collection<UUID> announcementIds) {
        Map<UUID, Set<UUID>> recipients = new HashMap<>();
        for (Object[] row : announcements.findRecipients(announcementIds)) {
            recipients.computeIfAbsent((UUID) row[0], id -> new HashSet<>()).add((UUID) row[1]);
        }
        Map<UUID, Set<UUID>> readers = new HashMap<>();
        for (Object[] row : notifications.findReaders(TargetScreen.ANNOUNCEMENT, announcementIds)) {
            readers.computeIfAbsent((UUID) row[0], id -> new HashSet<>()).add((UUID) row[1]);
        }
        Map<UUID, Set<UUID>> confirmers = new HashMap<>();
        for (AnnouncementConfirmation confirmation : confirmations.findByAnnouncementIds(announcementIds)) {
            confirmers.computeIfAbsent(confirmation.getAnnouncementId(), id -> new HashSet<>())
                    .add(confirmation.getEmployeeId());
        }
        Set<UUID> everyone = recipients.values().stream().flatMap(Set::stream).collect(Collectors.toSet());
        return new Delivery(recipients, readers, confirmers, lastContact(employees.findAll(everyone).values()));
    }

    private record Delivery(Map<UUID, Set<UUID>> recipients, Map<UUID, Set<UUID>> readers,
                            Map<UUID, Set<UUID>> confirmers, Map<UUID, Instant> contact) {

        int delivered(Announcement announcement) {
            Set<UUID> read = readers.getOrDefault(announcement.getId(), Set.of());
            Set<UUID> confirmed = confirmers.getOrDefault(announcement.getId(), Set.of());
            Instant publishedAt = Objects.requireNonNull(announcement.getPublishedAt(), "Only sent ones are counted");
            return (int) recipients.getOrDefault(announcement.getId(), Set.of()).stream()
                    .filter(recipient -> read.contains(recipient) || confirmed.contains(recipient)
                            || AnnouncementDelivery.reached(publishedAt, contact.get(recipient)))
                    .count();
        }

        int confirmed(Announcement announcement) {
            return confirmers.getOrDefault(announcement.getId(), Set.of()).size();
        }
    }

    /** Last app contact per employee ID, for employees with a user account. */
    private Map<UUID, Instant> lastContact(Collection<EmployeeInfo> people) {
        Map<UUID, UUID> employeeByUser = new HashMap<>();
        for (EmployeeInfo person : people) {
            if (person.userId() != null) {
                employeeByUser.put(person.userId(), person.id());
            }
        }
        Map<UUID, Instant> contact = new HashMap<>();
        appContacts.lastMobileContact(employeeByUser.keySet())
                .forEach((userId, at) -> contact.put(employeeByUser.get(userId), at));
        return contact;
    }

    private static Comparator<AnnouncementRecipientResponse> order(Sort sort) {
        Comparator<AnnouncementRecipientResponse> comparator = null;
        for (Sort.Order order : sort) {
            Comparator<AnnouncementRecipientResponse> next = RECIPIENT_ORDER.get(order.getProperty());
            next = order.isDescending() ? next.reversed() : next;
            comparator = comparator == null ? next : comparator.thenComparing(next);
        }
        Comparator<AnnouncementRecipientResponse> byId = Comparator.comparing(row -> row.employee().id());
        return comparator == null ? byId : comparator.thenComparing(byId);
    }

    private static List<IdName> teamsOf(Announcement announcement) {
        return announcement.getTeams().stream().map(team -> new IdName(team.getTeamId(), team.getName())).toList();
    }

    private static List<UUID> teamIds(List<AnnouncementTeam> teams) {
        return teams.stream().map(AnnouncementTeam::getTeamId).toList();
    }

    private static List<UUID> distinct(@Nullable List<UUID> ids) {
        return ids == null ? List.of() : List.copyOf(new LinkedHashSet<>(ids));
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
