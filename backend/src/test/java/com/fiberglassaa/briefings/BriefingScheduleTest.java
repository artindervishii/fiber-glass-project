package com.fiberglassaa.briefings;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class BriefingScheduleTest {

    private static final LocalDate DUE = LocalDate.of(2026, 12, 15);

    @Test
    void aPendingRecipientIsOverdueFromTheDayAfterTheDueDate() {
        assertThat(BriefingSchedule.overdue(false, DUE, DUE)).isFalse();
        assertThat(BriefingSchedule.overdue(false, DUE, DUE.plusDays(1))).isTrue();
        assertThat(BriefingSchedule.overdue(true, DUE, DUE.plusDays(30))).isFalse();
    }

    @Test
    void theNextRoundFollowsThePublishingDayByTheInterval() {
        assertThat(BriefingSchedule.nextRoundOn(LocalDate.of(2026, 1, 20), 12)).isEqualTo(LocalDate.of(2027, 1, 20));
        // Month ends clamp: 31 January plus one month is the last day of February.
        assertThat(BriefingSchedule.nextRoundOn(LocalDate.of(2027, 1, 31), 1)).isEqualTo(LocalDate.of(2027, 2, 28));
        assertThat(BriefingSchedule.nextRoundOn(LocalDate.of(2026, 1, 20), null)).isNull();
        assertThat(BriefingSchedule.nextRoundOn(null, 12)).isNull();
    }

    @Test
    void aRoundIsDueOnItsDayAndStaysDueUntilItIsCreated() {
        LocalDate published = LocalDate.of(2025, 12, 5);
        assertThat(BriefingSchedule.roundDue(published, 12, LocalDate.of(2026, 12, 4))).isFalse();
        assertThat(BriefingSchedule.roundDue(published, 12, LocalDate.of(2026, 12, 5))).isTrue();
        assertThat(BriefingSchedule.roundDue(published, 12, LocalDate.of(2026, 12, 9))).isTrue();
        assertThat(BriefingSchedule.roundDue(published, null, LocalDate.of(2030, 1, 1))).isFalse();
    }

    @Test
    void theSuccessorKeepsTheGapBetweenPublishingAndDueDate() {
        LocalDate published = LocalDate.of(2025, 12, 5);
        LocalDate dueOn = LocalDate.of(2025, 12, 19);
        LocalDate today = LocalDate.of(2026, 12, 7);
        assertThat(BriefingSchedule.successorDueOn(published, dueOn, today)).isEqualTo(LocalDate.of(2026, 12, 21));
        // A due date on the publishing day stays "today".
        assertThat(BriefingSchedule.successorDueOn(published, published, today)).isEqualTo(today);
    }
}
