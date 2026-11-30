package com.fiberglassaa.notifications;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface PushTicketRepository extends JpaRepository<PushTicket, String> {

    List<PushTicket> findByCreatedAtBeforeOrderByCreatedAt(Instant before, Pageable pageable);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from PushTicket t where t.createdAt < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
