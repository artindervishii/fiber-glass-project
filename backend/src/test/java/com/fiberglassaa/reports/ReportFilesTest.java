package com.fiberglassaa.reports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.zip.ZipFile;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** The same prepared report as CSV, XLSX and PDF: every row, typed cells, and text the PDF font cannot show. */
class ReportFilesTest {

    private static final int ROWS = 120;

    @TempDir
    Path temp;

    @Test
    void csvHasTheKeysAsHeaderAndEveryRow() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        long rows = ReportFiles.write(balances(), ReportFormat.CSV, out, "Year 2026");

        String[] lines = out.toString(StandardCharsets.UTF_8).substring(1).split("\r\n");
        assertThat(rows).isEqualTo(ROWS);
        assertThat(lines).hasSize(ROWS + 1);
        assertThat(lines[0]).startsWith("employeeNumber;employeeName;team;year;entitlementDays");
        assertThat(lines[1]).isEqualTo("E-0000;Łukasz Ödön 王;Crew A;2026;26;3,5;2027-03-31;;29,5;4;0;1;24,5");
    }

    @Test
    void xlsxKeepsNumbersAsNumbersUnderEnglishHeaders() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        long rows = ReportFiles.write(balances(), ReportFormat.XLSX, out, "Year 2026");

        Path file = temp.resolve("balances.xlsx");
        Files.write(file, out.toByteArray());
        try (ZipFile workbook = new ZipFile(file.toFile())) {
            String sheet = part(workbook, "xl/worksheets/sheet1.xml");
            String strings = part(workbook, "xl/sharedStrings.xml");
            assertThat(rows).isEqualTo(ROWS);
            assertThat(strings).contains("Entitlement days").contains("Carry over expires on");
            assertThat(sheet).containsPattern("<c r=\"E2\"[^>]*><v>26</v>")
                    .containsPattern("<c r=\"F2\"[^>]*><v>3.5</v>")
                    .contains("r=\"A" + (ROWS + 1) + "\"");
        }
    }

    @Test
    void pdfRepeatsTheHeaderOnEveryPageAndReplacesWhatTheFontCannotShow() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        long rows = ReportFiles.write(balances(), ReportFormat.PDF, out, "Year 2026 · Generated 2026-11-27 11:44");

        assertThat(rows).isEqualTo(ROWS);
        try (PDDocument document = Loader.loadPDF(out.toByteArray())) {
            int pages = document.getNumberOfPages();
            assertThat(pages).isGreaterThan(1);
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setStartPage(1);
            stripper.setEndPage(1);
            String first = stripper.getText(document);
            assertThat(first).contains("Leave balances").contains("Year 2026 · Generated 2026-11-27 11:44")
                    .contains("?ukasz Ödön ?").contains("1 / " + pages);
            stripper.setStartPage(pages);
            stripper.setEndPage(pages);
            String last = stripper.getText(document);
            assertThat(last).contains("Employee").contains("E-" + String.format("%04d", ROWS - 1))
                    .contains(pages + " / " + pages);
        }
    }

    private static PreparedReport balances() {
        return new PreparedReport(ReportKey.LEAVE_BALANCES, "leave-balances_2026", ReportCatalog.LEAVE_BALANCE_COLUMNS,
                (long) ROWS, sink -> {
                    for (int i = 0; i < ROWS; i++) {
                        sink.row(Arrays.asList(String.format("E-%04d", i), i == 0 ? "Łukasz Ödön 王" : "Anna Berg " + i,
                                "Crew A", 2026, 26, new BigDecimal("3.5"), LocalDate.of(2027, 3, 31), null,
                                new BigDecimal("29.5"), 4, 0, 1, new BigDecimal("24.5")));
                    }
                });
    }

    private static String part(ZipFile workbook, String name) throws Exception {
        try (InputStream in = workbook.getInputStream(workbook.getEntry(name))) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
