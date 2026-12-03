package com.fiberglassaa.reports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.ZipFile;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * The same prepared report as CSV, XLSX and PDF: every row, typed cells, text the PDF font cannot show, and the
 * company logo on PDF title pages.
 */
class ReportFilesTest {

    private static final int ROWS = 120;

    @TempDir
    Path temp;

    @Test
    void csvHasTheKeysAsHeaderAndEveryRow() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        long rows = ReportFiles.write(balances(), ReportFormat.CSV, out, "Year 2026", null);

        String[] lines = out.toString(StandardCharsets.UTF_8).substring(1).split("\r\n");
        assertThat(rows).isEqualTo(ROWS);
        assertThat(lines).hasSize(ROWS + 1);
        assertThat(lines[0]).startsWith("employeeNumber;employeeName;team;year;entitlementDays");
        assertThat(lines[1]).isEqualTo("E-0000;Łukasz Ödön 王;Crew A;2026;26;3,5;2027-03-31;;29,5;4;0;1;24,5");
    }

    @Test
    void xlsxKeepsNumbersAsNumbersUnderEnglishHeaders() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        long rows = ReportFiles.write(balances(), ReportFormat.XLSX, out, "Year 2026", null);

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

        long rows = ReportFiles.write(balances(), ReportFormat.PDF, out, "Year 2026 · Generated 2026-11-27 11:44",
                logo());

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
            // The logo sits beside the title, which only the first page has.
            assertThat(images(document.getPage(0).getResources())).singleElement()
                    .satisfies(image -> assertThat(image.getWidth()).isEqualTo(400));
            assertThat(images(document.getPage(pages - 1).getResources())).isEmpty();
        }
    }

    @Test
    void withoutALogoThePdfHasNoImage() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        ReportFiles.write(balances(), ReportFormat.PDF, out, "Year 2026", null);

        try (PDDocument document = Loader.loadPDF(out.toByteArray())) {
            assertThat(images(document.getPage(0).getResources())).isEmpty();
        }
    }

    @Test
    void monthlyTimesheetsGetASheetPerEmployeeAndTheCompanyTotalOneOfItsOwn() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        long rows = ReportFiles.write(ReportLayout.apply(timesheets(), null, true), ReportFormat.XLSX, out,
                "2026-11", null);

        Path file = temp.resolve("timesheets.xlsx");
        Files.write(file, out.toByteArray());
        try (ZipFile workbook = new ZipFile(file.toFile())) {
            // Two employees with three days and a total each, then the company total.
            assertThat(rows).isEqualTo(9);
            assertThat(part(workbook, "xl/workbook.xml")).contains("name=\"E-1 Anna Berg\"")
                    .contains("name=\"E-2 Ben Kurz  Lang\"").contains("name=\"Total\"");
            assertThat(part(workbook, "xl/worksheets/sheet1.xml")).contains("r=\"A5\"").doesNotContain("r=\"A6\"");
            assertThat(part(workbook, "xl/worksheets/sheet3.xml")).contains("r=\"A2\"")
                    .doesNotContain("r=\"A3\"");
            assertThat(part(workbook, "xl/sharedStrings.xml")).contains("Company total");
        }
    }

    @Test
    void monthlyTimesheetPdfsArePortraitPagesPerEmployeeWithSignatureLines() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        ReportFiles.write(ReportLayout.apply(timesheets(), null, true), ReportFormat.PDF, out, "1 – 30 Nov 2026",
                logo());

        try (PDDocument document = Loader.loadPDF(out.toByteArray())) {
            assertThat(document.getNumberOfPages()).isEqualTo(3);
            assertThat(document.getPage(0).getMediaBox().getWidth())
                    .isLessThan(document.getPage(0).getMediaBox().getHeight());
            PDFTextStripper stripper = new PDFTextStripper();
            for (int page = 1; page <= 2; page++) {
                stripper.setStartPage(page);
                stripper.setEndPage(page);
                String text = stripper.getText(document);
                assertThat(text).contains("Monthly timesheets").contains(page == 1 ? "E-1 Anna Berg" : "E-2 Ben")
                        .contains("Date, signature of the employee").contains("Date, signature of the supervisor")
                        .contains("Total").doesNotContain("Employee number");
            }
            stripper.setStartPage(3);
            stripper.setEndPage(3);
            assertThat(stripper.getText(document)).contains("Company total").contains("2880")
                    .doesNotContain("signature");
            // Every sheet repeats the title block with the logo; the image itself is stored once.
            List<COSBase> stored = new ArrayList<>();
            for (int page = 0; page < 3; page++) {
                PDResources resources = document.getPage(page).getResources();
                for (COSName name : resources.getXObjectNames()) {
                    stored.add(resources.getXObject(name).getCOSObject());
                }
            }
            assertThat(stored).hasSize(3).containsOnly(stored.getFirst());
        }
    }

    @Test
    void fileNamesWriteThePeriodAsShortAsItIs() {
        assertThat(ReportCatalog.baseName(ReportKey.MONTHLY_TIMESHEETS, null, LocalDate.parse("2026-11-01"),
                LocalDate.parse("2026-11-30"), null)).isEqualTo("monthly-timesheets_2026-11");
        assertThat(ReportCatalog.baseName(ReportKey.OVERTIME, null, LocalDate.parse("2026-11-16"),
                LocalDate.parse("2026-11-22"), null)).isEqualTo("overtime_2026-W47");
        assertThat(ReportCatalog.baseName(ReportKey.OVERTIME, null, LocalDate.parse("2026-12-28"),
                LocalDate.parse("2027-01-03"), null)).isEqualTo("overtime_2026-W53");
        assertThat(ReportCatalog.baseName(ReportKey.ATTENDANCE_SESSIONS, null, LocalDate.parse("2026-11-27"),
                LocalDate.parse("2026-11-27"), null)).isEqualTo("attendance_2026-11-27");
        assertThat(ReportCatalog.baseName(ReportKey.WORKING_HOURS, null, LocalDate.parse("2026-01-01"),
                LocalDate.parse("2026-12-31"), null)).isEqualTo("working-hours_2026");
        assertThat(ReportCatalog.baseName(ReportKey.PROJECT_HOURS, "FG-P/2026 014", LocalDate.parse("2026-03-02"),
                LocalDate.parse("2026-11-20"), null)).isEqualTo("project-hours_FG-P-2026-014_2026-03-02_2026-11-20");
        assertThat(ReportCatalog.baseName(ReportKey.LEAVE_BALANCES, null, null, null, 2026))
                .isEqualTo("leave-balances_2026");
        assertThat(ReportCatalog.baseName(ReportKey.LEAVE_REQUESTS, null, null, null, null))
                .isEqualTo("leave-requests");
    }

    /** Two employees' first three November days, as monthly timesheets group them. */
    private static PreparedReport timesheets() {
        return new PreparedReport(ReportKey.MONTHLY_TIMESHEETS, "monthly-timesheets_2026-11",
                ReportCatalog.MONTHLY_TIMESHEET_COLUMNS, null, sink -> {
                    for (String employee : new String[] {"E-1 Anna Berg", "E-2 Ben/Kurz: Lang"}) {
                        sink.group(employee);
                        String number = employee.substring(0, 3);
                        for (int day = 2; day <= 4; day++) {
                            sink.row(Arrays.asList(number, employee.substring(4), "Crew A", LocalDate.of(2026, 11, day),
                                    "WORKDAY", "Europe/Berlin", "2026-11-0" + day + " 07:00",
                                    "2026-11-0" + day + " 15:30", 30, 480, 480, 0, 0, "P-1 Leipzig", null,
                                    "APPROVED"));
                        }
                    }
                });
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

    /** A 400 × 200 PNG, as an uploaded logo. */
    private static byte[] logo() throws Exception {
        BufferedImage image = new BufferedImage(400, 200, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(image, "png", png);
        return png.toByteArray();
    }

    private static List<PDImageXObject> images(PDResources resources) throws Exception {
        List<PDImageXObject> images = new ArrayList<>();
        for (COSName name : resources.getXObjectNames()) {
            if (resources.getXObject(name) instanceof PDImageXObject image) {
                images.add(image);
            }
        }
        return images;
    }

    private static String part(ZipFile workbook, String name) throws Exception {
        try (InputStream in = workbook.getInputStream(workbook.getEntry(name))) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
