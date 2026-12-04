package com.fiberglassaa.organization;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TeamRepository extends JpaRepository<Team, UUID> {

    /** The team, locked until the transaction ends (assigning it to a project). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Team t where t.id = :id")
    Optional<Team> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
            select distinct m from Team t join t.supervisorIds s join t.memberIds m
            where s = :supervisorId and t.active = true""")
    List<UUID> findMemberIdsSupervisedBy(@Param("supervisorId") UUID supervisorId);

    @Query("""
            select count(t) > 0 from Team t join t.supervisorIds s join t.memberIds m
            where s = :supervisorId and m = :employeeId and t.active = true""")
    boolean isSupervisedBy(@Param("supervisorId") UUID supervisorId, @Param("employeeId") UUID employeeId);

    @Query("select t from Team t join t.memberIds m where m = :employeeId")
    Optional<Team> findTeamOfMember(@Param("employeeId") UUID employeeId);

    @Query("select m, t.id, t.name from Team t join t.memberIds m where m in :employeeIds")
    List<Object[]> findTeamsOfMembers(@Param("employeeIds") Collection<UUID> employeeIds);

    @Query("""
            select distinct other from Team t join t.memberIds m join t.memberIds other
            where m = :employeeId and other <> :employeeId and t.active = true""")
    List<UUID> findTeamMates(@Param("employeeId") UUID employeeId);

    @Query("""
            select distinct s from Team t join t.memberIds m join t.supervisorIds s
            where m = :employeeId and s <> :employeeId and t.active = true""")
    List<UUID> findSupervisorsOf(@Param("employeeId") UUID employeeId);

    @Query("""
            select distinct m, s from Team t join t.memberIds m join t.supervisorIds s
            where m in :employeeIds and s <> m and t.active = true""")
    List<Object[]> findSupervisorsOfMembers(@Param("employeeIds") Collection<UUID> employeeIds);

    @Query("select t.id, t.name from Team t where t.id in :teamIds")
    List<Object[]> findNames(@Param("teamIds") Collection<UUID> teamIds);

    @Query("select distinct m from Team t join t.memberIds m where t.id in :teamIds")
    List<UUID> findMemberIdsOfTeams(@Param("teamIds") Collection<UUID> teamIds);

    @Query("select t.id from Team t join t.supervisorIds s where s = :employeeId")
    List<UUID> findTeamIdsSupervisedBy(@Param("employeeId") UUID employeeId);

    @Query("select t.id, t.name from Team t join t.supervisorIds s where s = :employeeId order by t.name")
    List<Object[]> findTeamsSupervisedBy(@Param("employeeId") UUID employeeId);

    boolean existsByNameIgnoreCase(String name);

    @Query("select t.id, count(m) from Team t join t.memberIds m where t.id in :teamIds group by t.id")
    List<Object[]> countMembers(@Param("teamIds") Collection<UUID> teamIds);

    @Query("select t.id, s from Team t join t.supervisorIds s where t.id in :teamIds")
    List<Object[]> findSupervisorPairs(@Param("teamIds") Collection<UUID> teamIds);

    @Query("""
            select t from Team t
            where (:allowAll = true or t.id in :teamIds) and (:active is null or t.active = :active)""")
    Page<Team> search(@Param("allowAll") boolean allowAll, @Param("teamIds") Collection<UUID> teamIds,
                      @Param("active") Boolean active, Pageable pageable);

    /**
     * Global search: name contains the term (lower case, no wildcards); exact name, then prefix, then the rest.
     * Inactive teams only on request, after all active ones.
     */
    @Query(value = """
            select t from Team t
            where (:allowAll = true or t.id in :visibleIds) and lower(t.name) like concat('%', :term, '%')
              and (:includeInactive = true or t.active = true)
            order by case when t.active = true then 0 else 1 end,
                     case when lower(t.name) = :term then 0 when lower(t.name) like concat(:term, '%') then 1 else 2 end,
                     t.name, t.id""",
            countQuery = """
            select count(t) from Team t
            where (:allowAll = true or t.id in :visibleIds) and lower(t.name) like concat('%', :term, '%')
              and (:includeInactive = true or t.active = true)""")
    Page<Team> rankedSearch(@Param("allowAll") boolean allowAll, @Param("visibleIds") Collection<UUID> visibleIds,
                            @Param("term") String term, @Param("includeInactive") boolean includeInactive,
                            Pageable pageable);

    List<Team> findAllByIdIn(Collection<UUID> ids);
}
