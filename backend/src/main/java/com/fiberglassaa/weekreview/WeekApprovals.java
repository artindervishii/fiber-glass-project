package com.fiberglassaa.weekreview;

import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Review statuses of employees' weeks for other modules (reports). The caller checked access to the employees. */
@Service
@Transactional(readOnly = true)
public class WeekApprovals {

    private final WeekReviewRepository reviews;

    WeekApprovals(WeekReviewRepository reviews) {
        this.reviews = reviews;
    }

    /**
     * The status of every ISO week touching {@code from}–{@code to}, per employee and week start (Monday). Weeks
     * nobody reviewed are NOT_REVIEWED.
     */
    public Map<UUID, Map<LocalDate, WeekReviewStatus>> statuses(Collection<UUID> employeeIds, LocalDate from,
                                                               LocalDate to) {
        Map<UUID, Map<LocalDate, WeekReviewStatus>> result = new HashMap<>();
        List<UUID> ids = List.copyOf(employeeIds);
        for (UUID employeeId : ids) {
            result.put(employeeId, new HashMap<>());
        }
        if (ids.isEmpty()) {
            return result;
        }
        LocalDate last = to.with(DayOfWeek.MONDAY);
        for (LocalDate monday = from.with(DayOfWeek.MONDAY); !monday.isAfter(last); monday = monday.plusWeeks(1)) {
            for (UUID employeeId : ids) {
                result.get(employeeId).put(monday, WeekReviewStatus.NOT_REVIEWED);
            }
            for (WeekReview review : reviews.findByWeekStartAndEmployeeIdIn(monday, ids)) {
                result.get(review.getEmployeeId()).put(monday, review.getStatus());
            }
        }
        return result;
    }
}
