package com.fiberglassaa.briefings;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.briefings.api.BriefingRecipientStatus;
import com.fiberglassaa.reports.api.ReportFormat;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

/** The proof PDF is read by people (words), the CSV by spreadsheets and imports (enum values). */
class BriefingProofStatusTest {

    @Test
    void thePdfShowsWordsAndTheCsvKeepsTheEnumValues() {
        assertThat(BriefingService.proofStatus(BriefingRecipientStatus.CONFIRMED, ReportFormat.PDF))
                .isEqualTo("Confirmed");
        assertThat(BriefingService.proofStatus(BriefingRecipientStatus.PENDING, ReportFormat.PDF)).isEqualTo("Pending");
        assertThat(BriefingService.proofStatus(BriefingRecipientStatus.CONFIRMED, ReportFormat.CSV))
                .isEqualTo("CONFIRMED");
        assertThat(BriefingService.proofStatus(BriefingRecipientStatus.PENDING, ReportFormat.CSV)).isEqualTo("PENDING");
    }

    @ParameterizedTest
    @EnumSource(BriefingRecipientStatus.class)
    void everyStatusIsAWordInThePdf(BriefingRecipientStatus status) {
        assertThat(BriefingService.proofStatus(status, ReportFormat.PDF))
                .isNotEqualTo(status.name())
                .matches("[A-Z][a-z]+( [a-z]+)*");
    }
}
