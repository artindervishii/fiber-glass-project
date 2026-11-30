package com.fiberglassaa.reports;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class CsvWriterTest {

    @Test
    void startsWithAByteOrderMarkAndUsesSemicolonsAndCrlf() throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        CsvWriter csv = new CsvWriter(bytes);
        csv.row("employeeName", "workedMinutes");
        csv.row("Jürgen Groß", 480);
        csv.flush();

        byte[] raw = bytes.toByteArray();
        assertThat(raw).startsWith((byte) 0xEF, (byte) 0xBB, (byte) 0xBF);
        assertThat(new String(raw, StandardCharsets.UTF_8))
                .isEqualTo("﻿employeeName;workedMinutes\r\nJürgen Groß;480\r\n");
    }

    @Test
    void quotesSeparatorsQuotesAndLineBreaks() {
        assertThat(CsvWriter.cell("Lot 3; north")).isEqualTo("\"Lot 3; north\"");
        assertThat(CsvWriter.cell("the \"big\" trench")).isEqualTo("\"the \"\"big\"\" trench\"");
        assertThat(CsvWriter.cell("two\nlines")).isEqualTo("\"two\nlines\"");
        assertThat(CsvWriter.cell("plain, with comma")).isEqualTo("plain, with comma");
    }

    @Test
    void textThatCouldRunAsAFormulaGetsAnApostrophe() {
        assertThat(CsvWriter.cell("=HYPERLINK(\"http://evil\")")).isEqualTo("\"'=HYPERLINK(\"\"http://evil\"\")\"");
        assertThat(CsvWriter.cell("+49 341 123")).isEqualTo("'+49 341 123");
        assertThat(CsvWriter.cell("-2+3")).isEqualTo("'-2+3");
        assertThat(CsvWriter.cell("@SUM(A1)")).isEqualTo("'@SUM(A1)");
        assertThat(CsvWriter.cell("\tcmd")).isEqualTo("'\tcmd");
        assertThat(CsvWriter.cell("Müller-Lüdenscheidt")).isEqualTo("Müller-Lüdenscheidt");
    }

    @Test
    void numbersStayNumbersWithADecimalComma() {
        assertThat(CsvWriter.cell(-12)).isEqualTo("-12");
        assertThat(CsvWriter.cell(51.36121)).isEqualTo("51,36121");
        assertThat(CsvWriter.cell(-0.5)).isEqualTo("-0,5");
        assertThat(CsvWriter.cell(8.0)).isEqualTo("8");
        assertThat(CsvWriter.cell(new BigDecimal("12.50"))).isEqualTo("12,5");
        assertThat(CsvWriter.cell(null)).isEmpty();
        assertThat(CsvWriter.cell(true)).isEqualTo("true");
    }
}
