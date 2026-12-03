package com.fiberglassaa.weekreview;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface WeekReviewStepRepository extends JpaRepository<WeekReviewStep, UUID> {

    List<WeekReviewStep> findByWeekReviewIdInOrderByOccurredAtAscIdAsc(Collection<UUID> weekReviewIds);
}
