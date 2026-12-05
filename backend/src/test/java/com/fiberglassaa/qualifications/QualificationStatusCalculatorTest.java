package com.fiberglassaa.qualifications;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.qualifications.api.QualificationStatus;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class QualificationStatusCalculatorTest {

    private static final LocalDate EXPIRES = LocalDate.of(2027, 3, 31);

    @Test
    void withoutExpiryItIsAlwaysValid() {
        assertThat(QualificationStatusCalculator.status(null, 30, LocalDate.of(2099, 1, 1)))
                .isEqualTo(QualificationStatus.VALID);
        assertThat(QualificationStatusCalculator.daysUntilExpiry(null, LocalDate.of(2027, 1, 1))).isNull();
    }

    @Test
    void theReminderWindowOpensReminderDaysBeforeTheExpiryDate() {
        // 30 days before 31 March 2027 is 1 March.
        assertThat(QualificationStatusCalculator.status(EXPIRES, 30, LocalDate.of(2027, 2, 28)))
                .isEqualTo(QualificationStatus.VALID);
        assertThat(QualificationStatusCalculator.status(EXPIRES, 30, LocalDate.of(2027, 3, 1)))
                .isEqualTo(QualificationStatus.EXPIRING_SOON);
    }

    @Test
    void theExpiryDayItselfIsStillValidButExpiringAndTheNextDayExpired() {
        assertThat(QualificationStatusCalculator.status(EXPIRES, 30, EXPIRES))
                .isEqualTo(QualificationStatus.EXPIRING_SOON);
        assertThat(QualificationStatusCalculator.status(EXPIRES, 30, EXPIRES.plusDays(1)))
                .isEqualTo(QualificationStatus.EXPIRED);
    }

    @Test
    void zeroLeadTimeMeansExpiringOnlyOnTheExpiryDay() {
        assertThat(QualificationStatusCalculator.status(EXPIRES, 0, EXPIRES.minusDays(1)))
                .isEqualTo(QualificationStatus.VALID);
        assertThat(QualificationStatusCalculator.status(EXPIRES, 0, EXPIRES))
                .isEqualTo(QualificationStatus.EXPIRING_SOON);
    }

    @Test
    void daysUntilExpiryIsNegativeOnceExpired() {
        assertThat(QualificationStatusCalculator.daysUntilExpiry(EXPIRES, LocalDate.of(2027, 3, 1))).isEqualTo(30);
        assertThat(QualificationStatusCalculator.daysUntilExpiry(EXPIRES, EXPIRES)).isZero();
        assertThat(QualificationStatusCalculator.daysUntilExpiry(EXPIRES, LocalDate.of(2027, 4, 5))).isEqualTo(-5);
    }

    @Test
    void problemsComeFirst() {
        assertThat(QualificationStatusCalculator.urgency(QualificationStatus.EXPIRED))
                .isLessThan(QualificationStatusCalculator.urgency(QualificationStatus.EXPIRING_SOON));
        assertThat(QualificationStatusCalculator.urgency(QualificationStatus.EXPIRING_SOON))
                .isLessThan(QualificationStatusCalculator.urgency(QualificationStatus.VALID));
    }
}
