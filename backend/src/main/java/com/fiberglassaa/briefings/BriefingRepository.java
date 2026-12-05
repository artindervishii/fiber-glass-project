package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface BriefingRepository extends JpaRepository<Briefing, UUID> {

    /**
     * Briefings in the given statuses, optionally matching a title pattern. With {@code publishedOnly}, only those
     * that were published at some point (not a draft archived unpublished). Unless {@code allRecipients}, only those
     * with a recipient among {@code employeeIds}; with {@code overdueOnly}, only published ones past their due date
     * with a pending recipient (in scope).
     */
    @Query("""
            select b from Briefing b
            where b.status in :statuses
              and (:publishedOnly = false or b.publishedAt is not null)
              and (:pattern is null or lower(b.title) like :pattern)
              and (:allRecipients = true or exists (
                    select 1 from BriefingRecipient r where r.briefingId = b.id and r.employeeId in :employeeIds))
              and (:overdueOnly = false or (b.status = com.fiberglassaa.briefings.api.BriefingStatus.PUBLISHED
                    and b.dueOn < :today
                    and exists (select 1 from BriefingRecipient p where p.briefingId = b.id and p.confirmedAt is null
                                and (:allRecipients = true or p.employeeId in :employeeIds))))""")
    Page<Briefing> search(@Param("statuses") Collection<BriefingStatus> statuses,
                          @Param("publishedOnly") boolean publishedOnly,
                          @Param("pattern") String pattern,
                          @Param("allRecipients") boolean allRecipients,
                          @Param("employeeIds") Collection<UUID> employeeIds,
                          @Param("overdueOnly") boolean overdueOnly,
                          @Param("today") LocalDate today,
                          Pageable pageable);

    boolean existsByPreviousBriefingId(UUID previousBriefingId);

    @Query("select b.id from Briefing b where b.status = :status")
    List<UUID> findIdsByStatus(@Param("status") BriefingStatus status);

    /**
     * Records that today's overdue alert was raised; 0 when it already was today (at most one per briefing and day).
     * No version change.
     */
    @Modifying
    @Query(value = """
            update briefings set overdue_alerted_on = :today
            where id = :id and overdue_alerted_on is distinct from :today""", nativeQuery = true)
    int markOverdueAlerted(@Param("id") UUID id, @Param("today") LocalDate today);

    /** Those of the given briefings that already have a successor (the next round). */
    @Query("select b.previousBriefingId from Briefing b where b.previousBriefingId in :ids")
    List<UUID> findPredecessorsAmong(@Param("ids") Collection<UUID> ids);

    /** Records a manual reminder unless one was sent after {@code cutoff}; 0 means "too soon". No version change. */
    @Modifying
    @Query(value = """
            update briefings set last_reminded_at = :now
            where id = :id and (last_reminded_at is null or last_reminded_at <= :cutoff)""", nativeQuery = true)
    int markReminded(@Param("id") UUID id, @Param("now") Instant now, @Param("cutoff") Instant cutoff);
}
