package com.fiberglassaa.reports;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * CSV for spreadsheet users with a German locale: UTF-8 with a byte order mark (so Excel reads umlauts), {@code ;}
 * between cells, a decimal comma, CRLF line ends and RFC 4180 quoting. Text cells that a spreadsheet could run as
 * a formula (starting with {@code = + - @}, tab or CR) get a leading apostrophe. Numbers the server produced are
 * written as they are.
 */
final class CsvWriter implements ReportRowSink {

    static final char SEPARATOR = ';';
    private static final char BOM = '﻿';
    private static final String LINE_END = "\r\n";

    private final Writer out;

    CsvWriter(OutputStream stream) throws IOException {
        this.out = new BufferedWriter(new OutputStreamWriter(stream, StandardCharsets.UTF_8));
        out.write(BOM);
    }

    /**
     * One line. Cells: {@link CharSequence} and anything not listed below are text; {@link Integer}, {@link Long},
     * {@link Double} and {@link BigDecimal} are numbers; {@link Boolean} is {@code true}/{@code false}; null is empty.
     */
    @Override
    public void row(List<?> cells) throws IOException {
        StringBuilder line = new StringBuilder();
        for (int i = 0; i < cells.size(); i++) {
            if (i > 0) {
                line.append(SEPARATOR);
            }
            line.append(cell(cells.get(i)));
        }
        out.write(line.append(LINE_END).toString());
    }

    void row(Object... cells) throws IOException {
        row(java.util.Arrays.asList(cells));
    }

    /** Pushes what is buffered to the client, e.g. after each page of rows. */
    @Override
    public void flush() throws IOException {
        out.flush();
    }

    static String cell(@Nullable Object value) {
        return switch (value) {
            case null -> "";
            case Integer number -> number.toString();
            case Long number -> number.toString();
            case Double number -> decimal(BigDecimal.valueOf(number));
            case BigDecimal number -> decimal(number);
            case Boolean flag -> flag.toString();
            default -> text(value.toString());
        };
    }

    static String text(String value) {
        String guarded = value.isEmpty() || "=+-@\t\r".indexOf(value.charAt(0)) < 0 ? value : "'" + value;
        boolean quote = guarded.indexOf(SEPARATOR) >= 0 || guarded.indexOf('"') >= 0 || guarded.indexOf('\n') >= 0
                || guarded.indexOf('\r') >= 0;
        return quote ? '"' + guarded.replace("\"", "\"\"") + '"' : guarded;
    }

    private static String decimal(BigDecimal number) {
        return number.stripTrailingZeros().toPlainString().replace('.', ',');
    }
}
