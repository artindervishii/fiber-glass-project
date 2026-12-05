package com.fiberglassaa.sitereports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.sitereports.SiteReportPdf.Step;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportStatus;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

/** The report's history in the PDF header: submitting and reopening in the order they happened, with who did it. */
class SiteReportPdfTest {

    private static final EmployeeRef MARKUS = new EmployeeRef(UUID.randomUUID(), "FG-1001", "Markus Weber");
    private static final EmployeeRef ADMIN = new EmployeeRef(UUID.randomUUID(), "FG-0002", "Ada Admin");
    private static final Instant FIRST_SUBMIT = Instant.parse("2026-11-26T06:40:00Z");
    private static final Instant REOPEN = Instant.parse("2026-11-26T06:56:10Z");
    private static final Instant RESUBMIT = Instant.parse("2026-11-26T06:56:40Z");

    @Test
    void aReportSubmittedAgainAfterReopeningListsTheReopeningFirst() {
        assertThat(SiteReportPdf.history(SiteReportStatus.SUBMITTED, MARKUS, RESUBMIT, ADMIN, REOPEN))
                .containsExactly(new Step("Reopened", ADMIN, REOPEN), new Step("Submitted", MARKUS, RESUBMIT));
    }

    @Test
    void aReopenedDraftListsItsEarlierSubmissionFirst() {
        assertThat(SiteReportPdf.history(SiteReportStatus.DRAFT, MARKUS, FIRST_SUBMIT, ADMIN, REOPEN))
                .containsExactly(new Step("Submitted", MARKUS, FIRST_SUBMIT), new Step("Reopened", ADMIN, REOPEN));
    }

    @Test
    void onTheSameInstantTheStepBehindTheCurrentStatusComesLast() {
        assertThat(SiteReportPdf.history(SiteReportStatus.SUBMITTED, MARKUS, REOPEN, ADMIN, REOPEN))
                .extracting(Step::label).containsExactly("Reopened", "Submitted");
        assertThat(SiteReportPdf.history(SiteReportStatus.DRAFT, MARKUS, REOPEN, ADMIN, REOPEN))
                .extracting(Step::label).containsExactly("Submitted", "Reopened");
    }

    @Test
    void aReportThatWasNeverReopenedListsOnlyItsSubmissionAndADraftNothing() {
        assertThat(SiteReportPdf.history(SiteReportStatus.SUBMITTED, MARKUS, FIRST_SUBMIT, null, null))
                .containsExactly(new Step("Submitted", MARKUS, FIRST_SUBMIT));
        assertThat(SiteReportPdf.history(SiteReportStatus.DRAFT, null, null, null, null)).isEmpty();
    }

    @Test
    void thePdfNamesWhoReopenedAndListsTheStepsInTimeOrder() throws Exception {
        SiteReportResponse report = new SiteReportResponse(UUID.randomUUID(),
                new JobSiteRef(UUID.randomUUID(), "FTTH Leipzig-Gohlis · Lot 3", null),
                new IdName(UUID.randomUUID(), "FTTH Leipzig-Gohlis"), LocalDate.of(2026, 11, 26),
                SiteReportStatus.SUBMITTED, MARKUS, MARKUS, RESUBMIT, null, "Ducts laid.", List.of(), null, null, null,
                List.of(), 0, List.of(), REOPEN, ADMIN, RESUBMIT, 3);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        SiteReportPdf.write(report, "Fiberglass AA GmbH", null, List.of(), ZoneId.of("Europe/Berlin"), RESUBMIT, out);

        List<String> lines;
        try (PDDocument document = Loader.loadPDF(out.toByteArray())) {
            lines = new PDFTextStripper().getText(document).lines().map(String::strip).toList();
        }
        int reopened = lineStartingWith(lines, "Reopened");
        int submitted = lineStartingWith(lines, "Submitted");
        assertThat(reopened).isNotNegative().isLessThan(submitted);
        assertThat(lines.get(reopened)).contains("Ada Admin (FG-0002)").contains("2026-11-26 07:56");
        assertThat(lines.get(submitted)).contains("Markus Weber (FG-1001)").contains("2026-11-26 07:56");
    }

    private static int lineStartingWith(List<String> lines, String label) {
        return IntStream.range(0, lines.size()).filter(i -> lines.get(i).startsWith(label)).findFirst().orElse(-1);
    }
}
