package com.fiberglassaa.identity;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmployeeRepository extends JpaRepository<Employee, UUID> {

    Optional<Employee> findByUserId(UUID userId);

    @Query("select e from Employee e where lower(e.employeeNumber) = :number")
    Optional<Employee> findByEmployeeNumberIgnoreCase(@Param("number") String lowerCaseNumber);

    boolean existsByEmployeeNumberIgnoreCase(String employeeNumber);

    boolean existsByEmailIgnoreCase(String email);

    List<Employee> findAllByIdIn(Collection<UUID> ids);

    List<Employee> findAllByUserIdIn(Collection<UUID> userIds);

    @Query("select e.id from Employee e where e.active = true")
    List<UUID> findActiveIds();

    long countByWorkScheduleId(UUID workScheduleId);

    /**
     * Search for the management list. {@code restrictToIds} limits the result to the caller's scope
     * (pass {@code allowAll = true} to ignore it); {@code memberIds} filters by team when not null;
     * {@code roleCode} keeps employees whose account holds that role; {@code invitation} (an
     * {@link com.fiberglassaa.identity.api.InvitationFilter} name) keeps those whose newest invitation has that
     * status at {@code now}, or NONE: never invited.
     */
    @Query("""
            select e from Employee e
            where (:allowAll = true or e.id in :restrictToIds)
              and (:filterByIds = false or e.id in :memberIds)
              and (:active is null or e.active = :active)
              and (:roleCode is null or exists (
                   select u.id from User u join u.roles r where u.id = e.userId and r.code = :roleCode))
              and (:search is null
                   or lower(e.firstName) like :search or lower(e.lastName) like :search
                   or lower(concat(e.firstName, ' ', e.lastName)) like :search
                   or lower(e.employeeNumber) like :search or lower(e.email) like :search)
              and (:invitation is null
                   or (:invitation = 'NONE' and not exists (
                       select p.id from PasswordToken p where p.userId = e.userId
                         and p.purpose = com.fiberglassaa.identity.api.PasswordTokenPurpose.INVITATION))
                   or exists (
                       select p.id from PasswordToken p where p.userId = e.userId
                         and p.purpose = com.fiberglassaa.identity.api.PasswordTokenPurpose.INVITATION
                         and p.createdAt = (select max(latest.createdAt) from PasswordToken latest
                             where latest.userId = e.userId
                               and latest.purpose = com.fiberglassaa.identity.api.PasswordTokenPurpose.INVITATION)
                         and (case when p.usedAt is not null then 'ACCEPTED'
                                   when p.revokedAt is not null then 'REVOKED'
                                   when p.expiresAt > :now then 'PENDING'
                                   else 'EXPIRED' end) = :invitation))""")
    Page<Employee> search(@Param("allowAll") boolean allowAll,
                          @Param("restrictToIds") Collection<UUID> restrictToIds,
                          @Param("filterByIds") boolean filterByIds,
                          @Param("memberIds") Collection<UUID> memberIds,
                          @Param("active") Boolean active,
                          @Param("roleCode") String roleCode,
                          @Param("search") String search,
                          @Param("invitation") String invitation,
                          @Param("now") Instant now,
                          Pageable pageable);

    /**
     * Search for aggregating lists ({@link EmployeeQuery}): like {@link #search} plus an excluded employee and
     * employment overlapping {@code employedFrom..employedTo}, both required. Employment starts on the hire date,
     * or without one on the day the record was created, and ends on the leaving date or, for a deactivated
     * employee, the day of deactivation; days are in the employee's time zone.
     */
    @Query("""
            select e from Employee e
            where (:allowAll = true or e.id in :restrictToIds)
              and e.id <> :excludedId
              and (:filterByIds = false or e.id in :onlyIds)
              and (:active is null or e.active = :active)
              and (e.hiredOn <= :employedTo
                   or (e.hiredOn is null
                       and cast(function('timezone', e.timeZone, e.createdAt) as LocalDate) <= :employedTo))
              and (e.leftOn is null or e.leftOn >= :employedFrom)
              and (e.deactivatedAt is null
                   or cast(function('timezone', e.timeZone, e.deactivatedAt) as LocalDate) >= :employedFrom)
              and (:search is null
                   or lower(e.firstName) like :search or lower(e.lastName) like :search
                   or lower(concat(e.firstName, ' ', e.lastName)) like :search
                   or lower(e.employeeNumber) like :search or lower(e.email) like :search)""")
    Page<Employee> query(@Param("allowAll") boolean allowAll,
                         @Param("restrictToIds") Collection<UUID> restrictToIds,
                         @Param("excludedId") UUID excludedId,
                         @Param("filterByIds") boolean filterByIds,
                         @Param("onlyIds") Collection<UUID> onlyIds,
                         @Param("active") Boolean active,
                         @Param("employedFrom") LocalDate employedFrom,
                         @Param("employedTo") LocalDate employedTo,
                         @Param("search") String search,
                         Pageable pageable);

    /** Name, number or email contains the term (lower case, no wildcards); see {@link EmployeeSearch} for the order. */
    String MATCHES = """
            (lower(e.firstName) like concat('%', :term, '%') or lower(e.lastName) like concat('%', :term, '%')
             or lower(concat(e.firstName, ' ', e.lastName)) like concat('%', :term, '%')
             or lower(e.employeeNumber) like concat('%', :term, '%') or lower(e.email) like concat('%', :term, '%'))""";

    @Query(value = "select e from Employee e where (:allowAll = true or e.id in :restrictToIds)"
            + " and (:includeInactive = true or e.active = true) and " + MATCHES + """
             order by case when e.active = true then 0 else 1 end,
                      case when lower(e.employeeNumber) = :term or lower(e.email) = :term then 0
                           when lower(e.firstName) like concat(:term, '%') or lower(e.lastName) like concat(:term, '%')
                                or lower(concat(e.firstName, ' ', e.lastName)) like concat(:term, '%')
                                or lower(e.employeeNumber) like concat(:term, '%') then 1
                           else 2 end,
                      e.lastName, e.firstName, e.id""",
            countQuery = "select count(e) from Employee e where (:allowAll = true or e.id in :restrictToIds)"
                    + " and (:includeInactive = true or e.active = true) and " + MATCHES)
    Page<Employee> rankedSearch(@Param("allowAll") boolean allowAll,
                                @Param("restrictToIds") Collection<UUID> restrictToIds,
                                @Param("term") String term,
                                @Param("includeInactive") boolean includeInactive,
                                Pageable pageable);

    @Query("select e.id from Employee e where " + MATCHES + " order by e.id")
    List<UUID> findIdsMatching(@Param("term") String term, Pageable pageable);
}
