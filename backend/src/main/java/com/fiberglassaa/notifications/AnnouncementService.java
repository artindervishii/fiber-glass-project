package com.fiberglassaa.notifications;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.auth.AppContactService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.AnnouncementPublished;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementAuthor;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.AnnouncementRecipientResponse;
import com.fiberglassaa.notifications.api.AnnouncementRecipientStatus;
import com.fiberglassaa.notifications.api.AnnouncementReminderResponse;
import com.fiberglassaa.notifications.api.AnnouncementResponse;
import com.fiberglassaa.notifications.api.CreateAnnouncementRequest;
import com.fiberglassaa.notifications.api.PublishedAnnouncementResponse;
import com.fiberglassaa.notifications.api.TargetScreen;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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

/**
 * Company announcements (every active employee) and team updates (active members of the given teams). The
 * audience and the team names are stored as published; only the audience can open the announcement. The author
 * is not part of it.
 */
@Service
public class AnnouncementService {

    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "publishedAt");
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
    private final AppContactService appContacts;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final Clock clock;

    AnnouncementService(AnnouncementRepository announcements, AnnouncementConfirmationRepository confirmations,
                        NotificationRepository notifications, NotificationCenter center,
                        AppContactService appContacts, EmployeeDirectory employees, TeamDirectory teams,
                        AccessScope accessScope, CurrentUserProvider currentUser,
                        ApplicationEventPublisher events, AuditService audit, Clock clock) {
        this.announcements = announcements;
        this.confirmations = confirmations;
        this.notifications = notifications;
        this.center = center;
        this.appContacts = appContacts;
        this.employees = employees;
        this.teams = teams;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.events = events;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional
    public AnnouncementResponse publish(CreateAnnouncementRequest request) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        UUID author = currentUser.current().employeeId();
        if (request.eventEndsAt() != null
                && (request.eventStartsAt() == null || request.eventEndsAt().isBefore(request.eventStartsAt()))) {
            throw ApiException.invalidField("eventEndsAt", FieldErrorCode.INVALID);
        }
        List<UUID> teamIds = request.teamIds() == null ? List.of() : List.copyOf(new LinkedHashSet<>(request.teamIds()));
        List<AnnouncementTeam> targetTeams = List.of();
        Set<UUID> audience;
        if (request.audience() == AnnouncementAudience.ALL) {
            if (!teamIds.isEmpty()) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.NOT_ALLOWED);
            }
            audience = new HashSet<>(employees.activeEmployeeIds());
        } else {
            if (teamIds.isEmpty()) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.REQUIRED);
            }
            Map<UUID, IdName> known = teams.refs(teamIds);
            Set<UUID> members = teams.membersOf(teamIds);
            Set<UUID> teamsWithMembers = teams.teamsOf(members).values().stream().map(IdName::id)
                    .collect(Collectors.toSet());
            // Unknown teams and teams without members are refused: the update would reach nobody there.
            if (!known.keySet().containsAll(teamIds) || !teamsWithMembers.containsAll(teamIds)) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.NOT_ALLOWED);
            }
            targetTeams = teamIds.stream().map(id -> new AnnouncementTeam(id, known.get(id).name())).toList();
            audience = employees.findAll(members).values().stream().filter(EmployeeInfo::active)
                    .map(EmployeeInfo::id).collect(Collectors.toSet());
        }
        if (author != null) {
            audience.remove(author);
        }
        Announcement announcement = announcements.save(new Announcement(request.title().strip(), request.body().strip(),
                request.audience(), targetTeams, audience, accessScope.currentUserId(), author,
                request.eventStartsAt(), request.eventEndsAt(), blankToNull(request.locationName()),
                blankToNull(request.locationAddress()), Boolean.TRUE.equals(request.confirmationRequested()),
                request.priority() == null ? AnnouncementPriority.IMPORTANT : request.priority(), clock.instant()));
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("audience", request.audience());
        details.put("teamIds", teamIds);
        details.put("recipientCount", announcement.getRecipientCount());
        details.put("confirmationRequested", announcement.isConfirmationRequested());
        details.put("priority", announcement.getPriority());
        audit.record("ANNOUNCEMENT_PUBLISHED", "ANNOUNCEMENT", announcement.getId(), null, details);
        events.publishEvent(new AnnouncementPublished(announcement.getId()));
        return toResponse(announcement, true, null);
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
        return toResponse(announcements.findById(announcementId).orElseThrow(), false, confirmedAt);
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
     * Optional filters: statuses and the recipient's current team. Needs announcements.publish.
     */
    @Transactional(readOnly = true)
    public PageResponse<AnnouncementRecipientResponse> recipients(UUID announcementId,
                                                                  @Nullable Set<AnnouncementRecipientStatus> statuses,
                                                                  @Nullable UUID teamId, Pageable pageable) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Pageable page = Pagination.restrictSort(pageable, RECIPIENT_ORDER.keySet(), BY_TEAM);
        Announcement announcement = announcements.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found."));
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
            AnnouncementRecipientStatus status = AnnouncementDelivery.status(announcement.getPublishedAt(),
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
     * requested. Only active employees are reminded; the in-app notification stays as it is. Needs
     * announcements.publish.
     */
    @Transactional
    public AnnouncementReminderResponse remind(UUID announcementId) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Announcement announcement = announcements.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found."));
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

    /** Every published announcement, newest first (sort: publishedAt). Needs announcements.publish. */
    @Transactional(readOnly = true)
    public PageResponse<PublishedAnnouncementResponse> history(Pageable pageable) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Pageable page = Pagination.restrictSort(pageable, Set.of("publishedAt"), NEWEST_FIRST);
        Page<Announcement> result = announcements.findAll(page);
        return PageResponse.of(new PageImpl<>(published(result.getContent()), page,
                result.getTotalElements()));
    }

    /** One published announcement with its counts; NOT_FOUND when unknown. Needs announcements.publish. */
    @Transactional(readOnly = true)
    public PublishedAnnouncementResponse getPublished(UUID announcementId) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        Announcement announcement = announcements.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found."));
        return published(List.of(announcement)).getFirst();
    }

    private List<PublishedAnnouncementResponse> published(List<Announcement> page) {
        if (page.isEmpty()) {
            return List.of();
        }
        List<UUID> ids = page.stream().map(Announcement::getId).toList();
        Map<UUID, Integer> reads = new HashMap<>();
        for (Object[] row : notifications.countReadByTarget(TargetScreen.ANNOUNCEMENT, ids)) {
            reads.put((UUID) row[0], ((Number) row[1]).intValue());
        }
        Delivery delivery = delivery(ids);
        Map<UUID, EmployeeInfo> authors = employees.findAll(page.stream()
                .map(Announcement::getPublishedByEmployeeId).filter(Objects::nonNull).collect(Collectors.toSet()));
        return page.stream().map(announcement -> {
            EmployeeInfo author = announcement.getPublishedByEmployeeId() == null ? null
                    : authors.get(announcement.getPublishedByEmployeeId());
            return new PublishedAnnouncementResponse(announcement.getId(), announcement.getTitle(),
                    announcement.getBody(), announcement.getAudience(), teamsOf(announcement),
                    announcement.getPublishedAt(),
                    new AnnouncementAuthor(announcement.getPublishedByUserId(), announcement.getPublishedByEmployeeId(),
                            author == null ? null : author.displayName(), author == null ? null : author.jobTitle()),
                    announcement.getEventStartsAt(), announcement.getEventEndsAt(), announcement.getLocationName(),
                    announcement.getLocationAddress(), announcement.getRecipientCount(),
                    reads.getOrDefault(announcement.getId(), 0), announcement.isConfirmationRequested(),
                    delivery.delivered(announcement), delivery.confirmed(announcement),
                    announcement.getLastRemindedAt(), announcement.getPriority());
        }).toList();
    }

    /** Recipients, readers, confirmations and app contact for the given announcements, for their counts. */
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
            return (int) recipients.getOrDefault(announcement.getId(), Set.of()).stream()
                    .filter(recipient -> read.contains(recipient) || confirmed.contains(recipient)
                            || AnnouncementDelivery.reached(announcement.getPublishedAt(), contact.get(recipient)))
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

    private AnnouncementResponse toResponse(Announcement announcement, boolean management,
                                            @Nullable Instant confirmedAt) {
        EmployeeInfo author = announcement.getPublishedByEmployeeId() == null ? null
                : employees.find(announcement.getPublishedByEmployeeId()).orElse(null);
        List<IdName> targetTeams = announcement.getTeams().stream()
                .map(team -> new IdName(team.getTeamId(), team.getName())).toList();
        return new AnnouncementResponse(announcement.getId(), announcement.getTitle(), announcement.getBody(),
                announcement.getAudience(), targetTeams, announcement.getPublishedAt(),
                author == null ? null : author.displayName(), author == null ? null : author.jobTitle(),
                announcement.getEventStartsAt(), announcement.getEventEndsAt(), announcement.getLocationName(),
                announcement.getLocationAddress(), management ? announcement.getRecipientCount() : null,
                announcement.isConfirmationRequested(), confirmedAt, announcement.getPriority());
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
