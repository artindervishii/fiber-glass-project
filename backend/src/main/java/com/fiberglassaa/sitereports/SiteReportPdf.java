package com.fiberglassaa.sitereports;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.sitereports.api.QuantityUnit;
import com.fiberglassaa.sitereports.api.SiteReportCrewMember;
import com.fiberglassaa.sitereports.api.SiteReportQuantity;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportStatus;
import com.fiberglassaa.sitereports.api.SiteReportWeather;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import javax.imageio.ImageIO;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.font.encoding.GlyphList;
import org.apache.pdfbox.pdmodel.font.encoding.WinAnsiEncoding;
import org.apache.pdfbox.pdmodel.graphics.image.JPEGFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * One daily site report as an A4 PDF, in English like the other exports: company name and logo, job site, date,
 * weather, crew with hours, work performed, quantities, obstructions, incidents, notes and the photos as thumbnails.
 * HEIC photos can't be drawn with the JDK, so they are listed by caption only.
 */
final class SiteReportPdf implements Closeable {

    /** A photo of the report: the stored file for JPEG/PNG, no file for a format the PDF can't draw (HEIC). */
    record Photo(@Nullable String caption, @Nullable Path file) {
    }

    /** A step in the report's history as the header lists it: what happened, who did it (when known) and when. */
    record Step(String label, @Nullable EmployeeRef by, Instant at) {
    }

    static final String SUBMITTED = "Submitted";
    static final String REOPENED = "Reopened";

    private static final Logger log = LoggerFactory.getLogger(SiteReportPdf.class);

    private static final PDRectangle SIZE = PDRectangle.A4;
    private static final float MARGIN = 40;
    private static final float BODY = 9;
    private static final float SMALL = 7.5f;
    private static final float LEADING = BODY * 1.35f;
    private static final float LABEL_WIDTH = 100;
    private static final float CELL_PADDING = 3;
    private static final float LOGO_HEIGHT = 32;
    private static final float LOGO_WIDTH = 120;
    private static final int THUMBS_PER_ROW = 3;
    private static final float THUMB_HEIGHT = 120;
    private static final float THUMB_GAP = 12;
    private static final int THUMB_PIXELS = 480;
    private static final float JPEG_QUALITY = 0.8f;
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT);
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", Locale.ROOT);

    private final PDDocument document = new PDDocument(IOUtils.createTempFileOnlyStreamCache());
    private final PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    private final PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    private final ZoneId zone;
    private @Nullable PDPageContentStream page;
    private float y;

    private SiteReportPdf(ZoneId zone) {
        this.zone = zone;
    }

    /**
     * Writes the report; times are shown in {@code zone} (the company time zone). Photos are read one at a time and
     * drawn as small JPEG copies, so the PDF stays small.
     */
    static void write(SiteReportResponse report, String companyName, byte @Nullable [] logo, List<Photo> photos,
                      ZoneId zone, Instant generatedAt, OutputStream out) throws IOException {
        try (SiteReportPdf pdf = new SiteReportPdf(zone)) {
            pdf.render(report, companyName, logo, photos);
            pdf.footers(report, generatedAt);
            pdf.document.save(out);
        }
    }

    @Override
    public void close() throws IOException {
        if (page != null) {
            page.close();
        }
        document.close();
    }

    private void render(SiteReportResponse report, String companyName, byte @Nullable [] logo, List<Photo> photos)
            throws IOException {
        newPage();
        if (logo != null) {
            drawLogo(logo);
        }
        show(bold, 15, "Daily site report", MARGIN, y - 15);
        y -= 21;
        show(regular, BODY, companyName, MARGIN, y - BODY);
        y -= LEADING + 10;

        field("Job site", report.jobSite().name());
        if (report.jobSite().address() != null) {
            field("Address", report.jobSite().address());
        }
        field("Project", report.project() == null ? "-" : report.project().name());
        field("Date", report.date().toString());
        field("Status", report.status() == SiteReportStatus.SUBMITTED ? "Submitted" : "Draft");
        field("Written by", person(report.author()));
        for (Step step : history(report.status(), report.submittedBy(), report.submittedAt(), report.reopenedBy(),
                report.reopenedAt())) {
            String when = dateTime(step.at());
            field(step.label(), step.by() == null ? when : person(step.by()) + ", " + when);
        }
        field("Weather", weather(report.weather()));

        section("Crew");
        if (report.crew().isEmpty()) {
            paragraph("No attendance at this job site on this day.");
        } else {
            List<List<String>> rows = new ArrayList<>();
            for (SiteReportCrewMember member : report.crew()) {
                rows.add(List.of(member.employee().displayName(), member.employee().employeeNumber(),
                        time(member.firstStartAt()), member.working() ? "still working"
                                : member.lastEndAt() == null ? "-" : time(member.lastEndAt()),
                        hours(member.workedMinutes())));
            }
            rows.add(List.of("Total", "", "", "", hours(report.crewWorkedMinutes())));
            table(List.of("Employee", "No.", "First start", "Last end", "Hours"),
                    new float[] {0.38f, 0.14f, 0.16f, 0.18f, 0.14f}, rows, true);
        }

        section("Work performed");
        paragraph(orDash(report.workPerformed()));

        section("Quantities");
        if (report.quantities().isEmpty()) {
            paragraph("-");
        } else {
            List<List<String>> rows = new ArrayList<>();
            for (SiteReportQuantity quantity : report.quantities()) {
                rows.add(List.of(quantity.activity(), quantity.quantity().stripTrailingZeros().toPlainString(),
                        unit(quantity.unit())));
            }
            table(List.of("Activity", "Quantity", "Unit"), new float[] {0.62f, 0.2f, 0.18f}, rows, false);
        }

        section("Obstructions");
        paragraph(orDash(report.obstructions()));
        section("Incidents");
        paragraph(orDash(report.incidents()));
        if (report.notes() != null) {
            section("Notes");
            paragraph(report.notes());
        }

        section("Photos");
        if (photos.isEmpty()) {
            paragraph("-");
        } else {
            thumbnails(photos);
        }
        current().close();
        page = null;
    }

    /** "Generated …" and the page number at the bottom of every page. */
    private void footers(SiteReportResponse report, Instant generatedAt) throws IOException {
        int total = document.getNumberOfPages();
        String left = safe(report.jobSite().name() + " - " + report.date() + " - generated "
                + dateTime(generatedAt));
        for (int i = 0; i < total; i++) {
            try (PDPageContentStream footer = new PDPageContentStream(document, document.getPage(i),
                    PDPageContentStream.AppendMode.APPEND, true, true)) {
                String number = (i + 1) + " / " + total;
                write(footer, regular, SMALL, fit(regular, SMALL, left, SIZE.getWidth() - 3 * MARGIN), MARGIN,
                        MARGIN / 2);
                write(footer, regular, SMALL, number, SIZE.getWidth() - MARGIN - width(regular, SMALL, number),
                        MARGIN / 2);
            }
        }
    }

    private void field(String label, String value) throws IOException {
        List<String> lines = wrap(regular, BODY, value, contentWidth() - LABEL_WIDTH);
        room(lines.size() * LEADING);
        show(bold, BODY, label, MARGIN, y - BODY);
        for (String line : lines) {
            show(regular, BODY, line, MARGIN + LABEL_WIDTH, y - BODY);
            y -= LEADING;
        }
        y -= 2;
    }

    private void section(String title) throws IOException {
        room(LEADING * 3);
        y -= 10;
        show(bold, 11, title, MARGIN, y - 11);
        y -= 17;
    }

    /** Text with its own line breaks kept and long lines wrapped. */
    private void paragraph(String text) throws IOException {
        for (String source : text.split("\n", -1)) {
            for (String line : wrap(regular, BODY, source, contentWidth())) {
                room(LEADING);
                show(regular, BODY, line, MARGIN, y - BODY);
                y -= LEADING;
            }
        }
    }

    /** A table with a grey header; the header is repeated on each new page. The last row is bold when asked. */
    private void table(List<String> header, float[] fractions, List<List<String>> rows, boolean boldLastRow)
            throws IOException {
        float[] widths = new float[fractions.length];
        for (int c = 0; c < fractions.length; c++) {
            widths[c] = contentWidth() * fractions[c];
        }
        tableHeader(header, widths);
        for (int r = 0; r < rows.size(); r++) {
            PDType1Font font = boldLastRow && r == rows.size() - 1 ? bold : regular;
            List<List<String>> cells = new ArrayList<>();
            int lines = 1;
            for (int c = 0; c < widths.length; c++) {
                List<String> wrapped = wrap(font, BODY, rows.get(r).get(c), widths[c] - 2 * CELL_PADDING);
                cells.add(wrapped);
                lines = Math.max(lines, wrapped.size());
            }
            float height = lines * LEADING + 2;
            if (y - height < MARGIN) {
                newPage();
                tableHeader(header, widths);
            }
            cellRow(font, cells, widths);
            current().setStrokingColor(new Color(0.85f, 0.85f, 0.85f));
            current().moveTo(MARGIN, y - height);
            current().lineTo(MARGIN + contentWidth(), y - height);
            current().stroke();
            y -= height;
        }
        y -= 4;
    }

    private void tableHeader(List<String> header, float[] widths) throws IOException {
        room(LEADING * 3);
        float height = LEADING + 2;
        current().setNonStrokingColor(new Color(0.9f, 0.9f, 0.9f));
        current().addRect(MARGIN, y - height, contentWidth(), height);
        current().fill();
        current().setNonStrokingColor(Color.BLACK);
        List<List<String>> cells = new ArrayList<>();
        for (int c = 0; c < widths.length; c++) {
            cells.add(List.of(fit(bold, BODY, header.get(c), widths[c] - 2 * CELL_PADDING)));
        }
        cellRow(bold, cells, widths);
        y -= height;
    }

    private void cellRow(PDType1Font font, List<List<String>> cells, float[] widths) throws IOException {
        float x = MARGIN;
        for (int c = 0; c < widths.length; c++) {
            float lineY = y - BODY - 1;
            for (String line : cells.get(c)) {
                show(font, BODY, line, x + CELL_PADDING, lineY);
                lineY -= LEADING;
            }
            x += widths[c];
        }
    }

    /** Photos in rows of three, each fitted into its box, with the caption underneath. */
    private void thumbnails(List<Photo> photos) throws IOException {
        float boxWidth = (contentWidth() - (THUMBS_PER_ROW - 1) * THUMB_GAP) / THUMBS_PER_ROW;
        float rowHeight = THUMB_HEIGHT + 2 * SMALL * 1.3f + THUMB_GAP;
        for (int i = 0; i < photos.size(); i++) {
            int column = i % THUMBS_PER_ROW;
            if (column == 0) {
                if (i > 0) {
                    y -= rowHeight;
                }
                room(rowHeight);
            }
            Photo photo = photos.get(i);
            float x = MARGIN + column * (boxWidth + THUMB_GAP);
            PDImageXObject image = photo.file() == null ? null : thumbnail(photo.file());
            if (image == null) {
                current().setStrokingColor(new Color(0.75f, 0.75f, 0.75f));
                current().addRect(x, y - THUMB_HEIGHT, boxWidth, THUMB_HEIGHT);
                current().stroke();
                String note = photo.file() == null ? "Photo not shown (HEIC)" : "Photo could not be shown";
                show(regular, SMALL, note, x + 6, y - THUMB_HEIGHT / 2);
            } else {
                float scale = Math.min(boxWidth / image.getWidth(), THUMB_HEIGHT / image.getHeight());
                float width = image.getWidth() * scale;
                float height = image.getHeight() * scale;
                current().drawImage(image, x + (boxWidth - width) / 2, y - height, width, height);
            }
            float captionY = y - THUMB_HEIGHT - SMALL - 2;
            for (String line : wrap(regular, SMALL, orDash(photo.caption()), boxWidth).stream().limit(2).toList()) {
                show(regular, SMALL, line, x, captionY);
                captionY -= SMALL * 1.3f;
            }
        }
        y -= rowHeight;
    }

    /**
     * A small JPEG copy of the photo; null when the file is missing or doesn't decode (the PDF then shows an empty
     * box, logged with the error type only).
     */
    private @Nullable PDImageXObject thumbnail(Path file) throws IOException {
        BufferedImage source;
        try (InputStream in = Files.newInputStream(file)) {
            source = ImageIO.read(in);
        } catch (IOException ex) {
            log.warn("A site report photo could not be read for the PDF: {}", ex.getClass().getSimpleName());
            return null;
        }
        if (source == null) {
            log.warn("A site report photo could not be decoded for the PDF");
            return null;
        }
        double scale = Math.min(1.0, (double) THUMB_PIXELS / Math.max(source.getWidth(), source.getHeight()));
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        BufferedImage small = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = small.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, width, height);
            graphics.drawImage(source, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
        }
        return JPEGFactory.createFromImage(document, small, JPEG_QUALITY);
    }

    private void drawLogo(byte[] logo) throws IOException {
        PDImageXObject image = PDImageXObject.createFromByteArray(document, logo, "company-logo");
        float scale = Math.min(LOGO_HEIGHT / image.getHeight(), LOGO_WIDTH / image.getWidth());
        float width = image.getWidth() * scale;
        float height = image.getHeight() * scale;
        current().drawImage(image, SIZE.getWidth() - MARGIN - width, y - height, width, height);
    }

    /** Starts a new page when less than {@code height} is left above the bottom margin. */
    private void room(float height) throws IOException {
        if (y - height < MARGIN) {
            newPage();
        }
    }

    private void newPage() throws IOException {
        if (page != null) {
            page.close();
        }
        PDPage next = new PDPage(SIZE);
        document.addPage(next);
        page = new PDPageContentStream(document, next);
        y = SIZE.getHeight() - MARGIN;
    }

    private PDPageContentStream current() {
        if (page == null) {
            throw new IllegalStateException("No page open");
        }
        return page;
    }

    private void show(PDType1Font font, float size, String value, float x, float baseline) throws IOException {
        write(current(), font, size, safe(value), x, baseline);
    }

    private static void write(PDPageContentStream stream, PDType1Font font, float size, String value, float x,
                              float baseline) throws IOException {
        stream.beginText();
        stream.setFont(font, size);
        stream.newLineAtOffset(x, baseline);
        stream.showText(value);
        stream.endText();
    }

    /**
     * Breaks one line of text at spaces (inside a word when it has to) so each piece fits the width. Each character's
     * width is measured once, so long texts stay linear.
     */
    static List<String> wrap(PDType1Font font, float size, String value, float width) throws IOException {
        String text = safe(value).strip();
        float[] widths = new float[text.length()];
        for (int i = 0; i < text.length(); i++) {
            widths[i] = font.getStringWidth(text.substring(i, i + 1)) / 1000 * size;
        }
        List<String> lines = new ArrayList<>();
        int start = 0;
        while (start < text.length()) {
            float used = 0;
            int end = start;
            int lastSpace = -1;
            while (end < text.length() && used + widths[end] <= width) {
                if (text.charAt(end) == ' ') {
                    lastSpace = end;
                }
                used += widths[end];
                end++;
            }
            if (end >= text.length()) {
                lines.add(text.substring(start).strip());
                break;
            }
            int cut;
            if (text.charAt(end) == ' ') {
                cut = end;
            } else if (lastSpace > start) {
                cut = lastSpace;
            } else {
                cut = Math.max(end, start + 1);
            }
            lines.add(text.substring(start, cut).strip());
            start = cut;
            while (start < text.length() && text.charAt(start) == ' ') {
                start++;
            }
        }
        if (lines.isEmpty()) {
            lines.add("");
        }
        return lines;
    }

    private static String fit(PDType1Font font, float size, String value, float width) throws IOException {
        String text = safe(value);
        if (width(font, size, text) <= width) {
            return text;
        }
        int fits = text.length();
        while (fits > 0 && width(font, size, text.substring(0, fits) + "...") > width) {
            fits--;
        }
        return text.substring(0, fits).stripTrailing() + "...";
    }

    private static float width(PDType1Font font, float size, String value) throws IOException {
        return font.getStringWidth(value) / 1000 * size;
    }

    private static float contentWidth() {
        return SIZE.getWidth() - 2 * MARGIN;
    }

    /** Characters the standard font has no glyph for become '?'; tabs and other breaks become spaces. */
    private static String safe(String value) {
        StringBuilder safe = new StringBuilder(value.length());
        value.codePoints().forEach(cp -> {
            if (Character.isWhitespace(cp) || Character.isISOControl(cp)) {
                safe.append(' ');
            } else if (WinAnsiEncoding.INSTANCE.contains(GlyphList.getAdobeGlyphList().codePointToName(cp))) {
                safe.appendCodePoint(cp);
            } else {
                safe.append('?');
            }
        });
        return safe.toString();
    }

    /**
     * Submitting and reopening in the order they happened: a report reopened and submitted again lists "Reopened"
     * before "Submitted", a reopened draft the other way round. A reopened report keeps its earlier submission until
     * it is submitted again. On equal instants the step behind the current status comes last.
     */
    static List<Step> history(SiteReportStatus status, @Nullable EmployeeRef submittedBy,
                              @Nullable Instant submittedAt, @Nullable EmployeeRef reopenedBy,
                              @Nullable Instant reopenedAt) {
        List<Step> steps = new ArrayList<>(2);
        if (submittedAt != null) {
            steps.add(new Step(SUBMITTED, submittedBy, submittedAt));
        }
        if (reopenedAt != null) {
            steps.add(new Step(REOPENED, reopenedBy, reopenedAt));
        }
        String current = status == SiteReportStatus.SUBMITTED ? SUBMITTED : REOPENED;
        steps.sort(Comparator.comparing(Step::at).thenComparing(step -> step.label().equals(current)));
        return steps;
    }

    private String time(Instant instant) {
        return TIME.format(instant.atZone(zone));
    }

    private String dateTime(Instant instant) {
        return DATE_TIME.format(instant.atZone(zone));
    }

    private static String person(EmployeeRef employee) {
        return employee.displayName() + " (" + employee.employeeNumber() + ")";
    }

    private static String hours(int minutes) {
        return "%d:%02d".formatted(minutes / 60, minutes % 60);
    }

    private static String orDash(@Nullable String text) {
        return text == null ? "-" : text;
    }

    static String weather(@Nullable SiteReportWeather weather) {
        if (weather == null) {
            return "-";
        }
        String name = weather.condition().name().replace('_', ' ').toLowerCase(Locale.ROOT);
        String label = Character.toUpperCase(name.charAt(0)) + name.substring(1);
        return weather.temperatureC() == null ? label : label + ", " + weather.temperatureC() + " °C";
    }

    static String unit(QuantityUnit unit) {
        return switch (unit) {
            case METER -> "m";
            case PIECE -> "pcs";
            case SQUARE_METER -> "m²";
            case CUBIC_METER -> "m³";
            case HOUR -> "h";
        };
    }
}
