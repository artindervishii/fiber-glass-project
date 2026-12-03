package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import java.io.Closeable;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.font.encoding.GlyphList;
import org.apache.pdfbox.pdmodel.font.encoding.WinAnsiEncoding;
import org.jspecify.annotations.Nullable;

/**
 * An A4 landscape table: title and subtitle on the first page, the header of English column names repeated on every
 * page, page numbers in the footer. Dates, times and numbers always get the width they need; text columns share the
 * rest and wrap onto two lines before they are cut with an ellipsis. Text the standard PDF font cannot show is
 * replaced by '?'. Pages are cached in temporary files, not in memory.
 */
final class PdfReportWriter implements ReportRowSink, Closeable {

    private static final PDRectangle PAGE = new PDRectangle(PDRectangle.A4.getHeight(), PDRectangle.A4.getWidth());
    private static final float MARGIN = 28;
    private static final float PADDING = 2;
    private static final int MAX_LINES = 2;
    private static final String ELLIPSIS = "…";

    private final PDDocument document;
    private final OutputStream out;
    private final List<ReportColumn> columns;
    private final String title;
    private final String subtitle;
    private final PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    private final PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    private final float fontSize;
    private final float lineHeight;
    private final float[] widths;
    private final List<List<String>> header;
    private @Nullable PDPageContentStream content;
    private float y;
    private boolean shaded;

    PdfReportWriter(OutputStream out, String title, String subtitle, List<ReportColumn> columns) throws IOException {
        this.document = new PDDocument(IOUtils.createTempFileOnlyStreamCache());
        this.out = out;
        this.columns = columns;
        this.title = title;
        this.subtitle = subtitle;
        this.fontSize = columns.size() <= 10 ? 8 : columns.size() <= 16 ? 7 : 5.5f;
        this.lineHeight = fontSize * 1.2f;
        this.widths = widths(PAGE.getWidth() - 2 * MARGIN);
        List<List<String>> labels = new ArrayList<>();
        for (int c = 0; c < columns.size(); c++) {
            labels.add(wrap(bold, ReportCatalog.label(columns.get(c)), widths[c]));
        }
        this.header = List.copyOf(labels);
    }

    @Override
    public void row(List<?> cells) throws IOException {
        List<List<String>> lines = new ArrayList<>(columns.size());
        for (int c = 0; c < columns.size(); c++) {
            String value = text(c < cells.size() ? cells.get(c) : null);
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

    /** Writes the page numbers and the document. */
    void finish() throws IOException {
        if (content == null) {
            newPage();
        }
        current().close();
        content = null;
        int total = document.getNumberOfPages();
        for (int i = 0; i < total; i++) {
            try (PDPageContentStream footer = new PDPageContentStream(document, document.getPage(i),
                    PDPageContentStream.AppendMode.APPEND, true, true)) {
                String label = (i + 1) + " / " + total;
                float width = regular.getStringWidth(label) / 1000 * 7;
                show(footer, regular, 7, label, PAGE.getWidth() - MARGIN - width, MARGIN / 2);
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
        PDPage page = new PDPage(PAGE);
        document.addPage(page);
        PDPageContentStream stream = new PDPageContentStream(document, page);
        content = stream;
        y = PAGE.getHeight() - MARGIN;
        if (document.getNumberOfPages() == 1) {
            show(stream, bold, 12, safe(title), MARGIN, y - 12);
            y -= 16;
            show(stream, regular, 8, safe(subtitle), MARGIN, y - 8);
            y -= 14;
        }
        float height = height(header);
        band(stream, 0.88f, height);
        cells(stream, bold, header, height);
        shaded = false;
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
        page.addRect(MARGIN, y - height, PAGE.getWidth() - 2 * MARGIN, height);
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
     * Every column is at least as wide as its longest header word and, for dates, times and numbers, as their
     * longest usual value. Text columns share what is left; if nothing is left, all columns shrink alike.
     */
    private float[] widths(float total) throws IOException {
        float[] widths = new float[columns.size()];
        float fixed = 0;
        int texts = 0;
        for (int c = 0; c < columns.size(); c++) {
            ReportColumn column = columns.get(c);
            float widest = width(regular, sample(column.type()));
            for (String word : ReportCatalog.label(column).split(" ")) {
                widest = Math.max(widest, width(bold, word));
            }
            widths[c] = widest + 2 * PADDING;
            fixed += widths[c];
            if (column.type() == ReportColumnType.TEXT) {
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

    private static String text(@Nullable Object cell) {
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
