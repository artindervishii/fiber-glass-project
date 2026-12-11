package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import java.io.Closeable;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.font.encoding.GlyphList;
import org.apache.pdfbox.pdmodel.font.encoding.WinAnsiEncoding;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.jspecify.annotations.Nullable;

/**
 * An A4 landscape table: title, subtitle and the company logo (top right, if there is one) on the first page, the
 * header of column names repeated on every page, page numbers in the footer, all in the file's language
 * ({@link FileWords}); with a {@link FileWords.DateStyle} dates and times read in the language's format. Documents
 * per employee (monthly timesheets) are A4 portrait instead: each employee starts a page with the title block, headed
 * with their number and name (which leaves the table), and their rows end with lines for the date and the signatures
 * of employee and supervisor. Dates, times, numbers and header words always get the width they need (the font gets
 * smaller when they would not fit); text columns share the rest and wrap onto two lines before they are cut with an
 * ellipsis. Text the standard PDF font cannot show is replaced by '?'. Pages are cached in temporary files, not in
 * memory.
 */
final class PdfReportWriter implements ReportRowSink, Closeable {

    private static final PDRectangle LANDSCAPE = new PDRectangle(PDRectangle.A4.getHeight(), PDRectangle.A4.getWidth());
    private static final Set<String> IN_HEADING = Set.of("employeeNumber", "employeeName");
    private static final float SIGNATURE_HEIGHT = 56;
    /** The logo fits a box this high (the title block) and this wide, keeping its proportions. */
    private static final float LOGO_HEIGHT = 28;
    private static final float LOGO_WIDTH = 112;
    private static final float MARGIN = 28;
    private static final float PADDING = 2;
    private static final int MAX_LINES = 2;
    /** The table's font gets smaller, down to this size, before any column is narrower than it needs. */
    private static final float MIN_FONT_SIZE = 4.5f;
    private static final String ELLIPSIS = "…";

    private final PDDocument document;
    private final OutputStream out;
    private final PDRectangle pageSize;
    private final boolean perEmployee;
    private final int[] visible;
    private final List<ReportColumn> columns;
    private final List<String> headers;
    private final List<String> samples;
    private final FileWords words;
    private final String title;
    private final String subtitle;
    private final byte @Nullable [] logoContent;
    private @Nullable PDImageXObject logo;
    private final PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    private final PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    private final float fontSize;
    private final float lineHeight;
    private final float[] widths;
    private final List<List<String>> header;
    private @Nullable PDPageContentStream content;
    private float y;
    private boolean shaded;
    private @Nullable String heading;
    private boolean groupOpen;

    PdfReportWriter(OutputStream out, String title, String subtitle, List<ReportColumn> allColumns,
                    boolean perEmployee, byte @Nullable [] logo, FileWords words) throws IOException {
        this.document = new PDDocument(IOUtils.createTempFileOnlyStreamCache());
        this.out = out;
        this.perEmployee = perEmployee;
        this.pageSize = perEmployee ? PDRectangle.A4 : LANDSCAPE;
        List<Integer> shown = new ArrayList<>();
        for (int c = 0; c < allColumns.size(); c++) {
            if (!perEmployee || !IN_HEADING.contains(allColumns.get(c).key())) {
                shown.add(c);
            }
        }
        if (shown.isEmpty()) {
            for (int c = 0; c < allColumns.size(); c++) {
                shown.add(c);
            }
        }
        this.visible = shown.stream().mapToInt(Integer::intValue).toArray();
        this.columns = shown.stream().map(allColumns::get).toList();
        this.headers = shown.stream().map(words.headers()::get).map(PdfReportWriter::safe).toList();
        this.samples = shown.stream().map(words.samples()::get).map(PdfReportWriter::safe).toList();
        this.words = words;
        this.title = title;
        this.subtitle = subtitle;
        this.logoContent = logo;
        float available = pageSize.getWidth() - 2 * MARGIN;
        float[] natural = naturalWidths();
        this.fontSize = fontSize(natural, available);
        this.lineHeight = fontSize * 1.2f;
        this.widths = widths(natural, available);
        List<List<String>> labels = new ArrayList<>();
        for (int c = 0; c < columns.size(); c++) {
            labels.add(wrap(bold, headers.get(c), widths[c]));
        }
        this.header = List.copyOf(labels);
    }

    @Override
    public void row(List<?> cells) throws IOException {
        List<List<String>> lines = new ArrayList<>(columns.size());
        for (int c = 0; c < columns.size(); c++) {
            String value = text(columns.get(c).type(), visible[c] < cells.size() ? cells.get(visible[c]) : null);
            lines.add(columns.get(c).type() == ReportColumnType.TEXT ? wrap(regular, value, widths[c])
                    : List.of(fit(regular, value, widths[c])));
        }
        float height = height(lines);
        if (content == null || y - height < MARGIN) {
            newPage();
        }
        PDPageContentStream page = current();
        if (shaded) {
            band(page, 0.96f, height);
        }
        shaded = !shaded;
        cells(page, regular, lines, height);
    }

    /** Documents per employee: the previous employee's signature lines, then a page for this one. */
    @Override
    public void group(String label) throws IOException {
        if (perEmployee) {
            closeGroup();
            heading = label;
            groupOpen = true;
            newPage();
        }
    }

    /** Documents per employee: the company total goes on a page of its own. */
    @Override
    public void endGroups() throws IOException {
        if (perEmployee) {
            closeGroup();
            heading = words.companyTotal();
            newPage();
        }
    }

    /** Writes the page numbers and the document. */
    void finish() throws IOException {
        closeGroup();
        if (content == null) {
            newPage();
        }
        current().close();
        content = null;
        int total = document.getNumberOfPages();
        for (int i = 0; i < total; i++) {
            try (PDPageContentStream footer = new PDPageContentStream(document, document.getPage(i),
                    PDPageContentStream.AppendMode.APPEND, true, true)) {
                String label = safe(words.pages().of(i + 1, total));
                float width = regular.getStringWidth(label) / 1000 * 7;
                show(footer, regular, 7, label, pageSize.getWidth() - MARGIN - width, MARGIN / 2);
            }
        }
        document.save(out);
    }

    @Override
    public void close() throws IOException {
        if (content != null) {
            content.close();
        }
        document.close();
    }

    private void newPage() throws IOException {
        if (content != null) {
            content.close();
        }
        PDPage page = new PDPage(pageSize);
        document.addPage(page);
        PDPageContentStream stream = new PDPageContentStream(document, page);
        content = stream;
        y = pageSize.getHeight() - MARGIN;
        if (document.getNumberOfPages() == 1 || perEmployee) {
            drawLogo(stream);
            show(stream, bold, 12, safe(title), MARGIN, y - 12);
            y -= 16;
            show(stream, regular, 8, safe(subtitle), MARGIN, y - 8);
            y -= 14;
        }
        if (heading != null) {
            show(stream, bold, 10, safe(heading), MARGIN, y - 10);
            y -= 16;
        }
        float height = height(header);
        band(stream, 0.88f, height);
        cells(stream, bold, header, height);
        shaded = false;
    }

    /** The company logo in the top right corner, beside the title block. The image is stored once per document. */
    private void drawLogo(PDPageContentStream page) throws IOException {
        if (logoContent == null) {
            return;
        }
        PDImageXObject image = logo;
        if (image == null) {
            image = PDImageXObject.createFromByteArray(document, logoContent, "company-logo");
            logo = image;
        }
        float scale = Math.min(LOGO_HEIGHT / image.getHeight(), LOGO_WIDTH / image.getWidth());
        float width = image.getWidth() * scale;
        float height = image.getHeight() * scale;
        page.drawImage(image, pageSize.getWidth() - MARGIN - width, y - height, width, height);
    }

    /** Lines for the date and the signatures of employee and supervisor under the employee's rows. */
    private void closeGroup() throws IOException {
        if (!groupOpen) {
            return;
        }
        groupOpen = false;
        if (content == null || y - SIGNATURE_HEIGHT < MARGIN) {
            newPage();
        }
        PDPageContentStream page = current();
        float line = y - SIGNATURE_HEIGHT + 18;
        List<String> labels = words.signatures();
        float half = (pageSize.getWidth() - 2 * MARGIN) / Math.max(1, labels.size());
        page.setLineWidth(0.5f);
        for (int i = 0; i < labels.size(); i++) {
            float left = MARGIN + i * half;
            page.moveTo(left, line);
            page.lineTo(left + half - 24, line);
            page.stroke();
            show(page, regular, 7, safe(labels.get(i)), left, line - 10);
        }
        y -= SIGNATURE_HEIGHT;
    }

    private PDPageContentStream current() {
        if (content == null) {
            throw new IllegalStateException("No page is open");
        }
        return content;
    }

    /** A shaded band across the table for the row whose top is at {@code y}. */
    private void band(PDPageContentStream page, float grey, float height) throws IOException {
        page.setNonStrokingColor(grey);
        page.addRect(MARGIN, y - height, pageSize.getWidth() - 2 * MARGIN, height);
        page.fill();
        page.setNonStrokingColor(0f);
    }

    /** The lines of each cell of a row whose top is at {@code y}; numbers are right-aligned. Moves {@code y} below. */
    private void cells(PDPageContentStream page, PDType1Font font, List<List<String>> lines, float height)
            throws IOException {
        float x = MARGIN;
        float top = y - (height - lineHeight * maxLines(lines)) / 2;
        for (int c = 0; c < columns.size(); c++) {
            boolean right = isNumeric(columns.get(c).type());
            List<String> cell = lines.get(c);
            for (int i = 0; i < cell.size(); i++) {
                String value = cell.get(i);
                if (value.isEmpty()) {
                    continue;
                }
                float left = right ? x + widths[c] - PADDING - width(font, value) : x + PADDING;
                show(page, font, fontSize, value, left, top - i * lineHeight - fontSize * 0.95f);
            }
            x += widths[c];
        }
        y -= height;
    }

    private float height(List<List<String>> lines) {
        return maxLines(lines) * lineHeight + fontSize * 0.7f;
    }

    private static int maxLines(List<List<String>> lines) {
        int most = 1;
        for (List<String> cell : lines) {
            most = Math.max(most, cell.size());
        }
        return most;
    }

    private static void show(PDPageContentStream page, PDType1Font font, float size, String value, float x,
                             float baseline) throws IOException {
        page.beginText();
        page.setFont(font, size);
        page.newLineAtOffset(x, baseline);
        page.showText(value);
        page.endText();
    }

    /** Breaks text into at most two lines at spaces (inside a word when it has to); the last line is cut to fit. */
    private List<String> wrap(PDType1Font font, String value, float width) throws IOException {
        float available = width - 2 * PADDING;
        List<String> lines = new ArrayList<>(MAX_LINES);
        String rest = value.strip();
        while (lines.size() < MAX_LINES - 1 && !rest.isEmpty() && width(font, rest) > available) {
            float[] advance = advance(font, rest);
            int fits = 0;
            while (fits < rest.length() && advance[fits + 1] <= available) {
                fits++;
            }
            int space = rest.lastIndexOf(' ', fits);
            int cut = space > 0 ? space : Math.max(fits, 1);
            lines.add(rest.substring(0, cut).strip());
            rest = rest.substring(cut).strip();
        }
        if (!rest.isEmpty() || lines.isEmpty()) {
            lines.add(fit(font, rest, width));
        }
        return lines;
    }

    /** Cuts the text with an ellipsis until it fits the column. */
    private String fit(PDType1Font font, String value, float width) throws IOException {
        float available = width - 2 * PADDING;
        float[] advance = advance(font, value);
        if (advance[value.length()] <= available) {
            return value;
        }
        float room = available - width(font, ELLIPSIS);
        int fits = 0;
        while (fits < value.length() && advance[fits + 1] <= room) {
            fits++;
        }
        return fits == 0 ? "" : value.substring(0, fits).stripTrailing() + ELLIPSIS;
    }

    /** Width of the first n characters, for each n. */
    private float[] advance(PDType1Font font, String value) throws IOException {
        float[] advance = new float[value.length() + 1];
        for (int i = 0; i < value.length(); i++) {
            advance[i + 1] = advance[i] + width(font, value.substring(i, i + 1));
        }
        return advance;
    }

    private float width(PDType1Font font, String value) throws IOException {
        return font.getStringWidth(value) / 1000 * fontSize;
    }

    /**
     * What each column needs at a font size of 1: its longest header word, the longest word of its codes and, for
     * dates, times and numbers, their longest usual value.
     */
    private float[] naturalWidths() throws IOException {
        float[] natural = new float[columns.size()];
        for (int c = 0; c < columns.size(); c++) {
            float widest = Math.max(regular.getStringWidth(sample(columns.get(c).type())),
                    regular.getStringWidth(samples.get(c))) / 1000;
            for (String word : headers.get(c).split(" ")) {
                widest = Math.max(widest, bold.getStringWidth(word) / 1000);
            }
            natural[c] = widest;
        }
        return natural;
    }

    /**
     * 8 pt for up to 10 columns, 7 pt for up to 16, else 5.5 pt; smaller (down to {@link #MIN_FONT_SIZE}) when the
     * columns would not fit the page otherwise, as long German or Albanian header words can make them.
     */
    private float fontSize(float[] natural, float available) {
        float preferred = columns.size() <= 10 ? 8 : columns.size() <= 16 ? 7 : 5.5f;
        float needed = 0;
        for (float width : natural) {
            needed += width;
        }
        float fits = needed == 0 ? preferred : (available - 2 * PADDING * natural.length) / needed;
        return Math.max(MIN_FONT_SIZE, Math.min(preferred, fits));
    }

    /**
     * Every column gets what it needs at the table's font size; text columns share what is left. Only if even the
     * smallest font does not fit do all columns shrink alike.
     */
    private float[] widths(float[] natural, float total) {
        float[] widths = new float[columns.size()];
        float fixed = 0;
        int texts = 0;
        for (int c = 0; c < columns.size(); c++) {
            widths[c] = natural[c] * fontSize + 2 * PADDING;
            fixed += widths[c];
            if (columns.get(c).type() == ReportColumnType.TEXT) {
                texts++;
            }
        }
        float spare = total - fixed;
        for (int c = 0; c < widths.length; c++) {
            if (spare < 0) {
                widths[c] *= total / fixed;
            } else if (texts == 0) {
                widths[c] += spare / widths.length;
            } else if (columns.get(c).type() == ReportColumnType.TEXT) {
                widths[c] += spare / texts;
            }
        }
        return widths;
    }

    private static String sample(ReportColumnType type) {
        return switch (type) {
            case DATE -> "0000-00-00";
            case DATETIME -> "0000-00-00 00:00";
            case MINUTES -> "-00000";
            case DAYS -> "-000.5";
            case NUMBER -> "-00.00000";
            case BOOLEAN -> "false";
            case TEXT -> "";
        };
    }

    private String text(ReportColumnType type, @Nullable Object cell) {
        FileWords.DateStyle dates = words.dates();
        if (dates != null && cell != null) {
            if (type == ReportColumnType.DATE) {
                LocalDate day = FileWords.DateStyle.date(cell);
                if (day != null) {
                    return dates.date().format(day);
                }
            } else if (type == ReportColumnType.DATETIME) {
                LocalDateTime time = FileWords.DateStyle.dateTime(cell);
                if (time != null) {
                    return dates.dateTime().format(time);
                }
            }
        }
        return switch (cell) {
            case null -> "";
            case Double number -> BigDecimal.valueOf(number).stripTrailingZeros().toPlainString();
            case BigDecimal number -> number.stripTrailingZeros().toPlainString();
            default -> safe(cell.toString());
        };
    }

    /** Characters the WinAnsi-encoded standard font has no glyph for become '?'; line breaks become spaces. */
    static String safe(String value) {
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

    private static boolean isNumeric(ReportColumnType type) {
        return type == ReportColumnType.NUMBER || type == ReportColumnType.MINUTES || type == ReportColumnType.DAYS;
    }
}
