package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.MessageSource;

/**
 * The words and date formats of report files in one language: report names, column headers, the codes cells hold
 * (day types, statuses, leave types, marks, locations, yes/no), totals rows, PDF subtitles, page numbers and
 * signature lines, and file names. Data people entered (names, teams, job sites, notes) is never translated.
 */
final class ReportText {

    private final MessageSource messages;
    private final Locale locale;
    private final DateTimeFormatter date;
    private final DateTimeFormatter dateTime;

    ReportText(MessageSource messages, Locale locale) {
        this.messages = messages;
        this.locale = locale;
        this.date = DateTimeFormatter.ofPattern(text("format.date"), Locale.ROOT);
        this.dateTime = DateTimeFormatter.ofPattern(text("format.dateTime"), Locale.ROOT);
    }

    /** en, de or sq. */
    String language() {
        return locale.getLanguage();
    }

    /** The report's name: the PDF title and the name of its single XLSX sheet. */
    String title(ReportKey report) {
        return text("report." + report.name());
    }

    String header(ReportColumn column) {
        return text("column." + column.key());
    }

    /**
     * The file name without prefix and extension: the report's name in this language (ASCII, e.g.
     * {@code permbledhje-e-oreve}) ahead of the qualifier and period of {@link ReportCatalog#baseName}.
     */
    String baseName(PreparedReport report) {
        String english = ReportCatalog.slug(report.key());
        String base = report.baseName();
        return base.startsWith(english) ? text("file." + report.key().name()) + base.substring(english.length())
                : base;
    }

    /**
     * A cell as files show it: the codes of the column's value group in words (lists of codes too), booleans as
     * yes/no and the label of a totals row; everything else as it is.
     */
    @Nullable Object cell(ReportColumn column, @Nullable Object value) {
        return switch (value) {
            case null -> null;
            case ReportLayout.TotalLabel label -> total(label);
            case Boolean flag -> text(flag ? "value.yes" : "value.no");
            case String code -> {
                String group = ReportCatalog.valueGroup(column.key());
                if (group == null) {
                    yield code;
                }
                if (!ReportCatalog.listColumn(column.key())) {
                    yield word(group, code);
                }
                yield Arrays.stream(code.split(",")).map(String::strip).filter(part -> !part.isEmpty())
                        .map(part -> word(group, part)).collect(Collectors.joining(", "));
            }
            default -> value;
        };
    }

    String total(ReportLayout.TotalLabel label) {
        return text(switch (label) {
            case GROUP -> "total.group";
            case COMPANY -> "total.company";
        });
    }

    /** Headers, the company total, signature lines, page numbers and date formats for the writers. */
    FileWords fileWords(List<ReportColumn> columns) {
        return new FileWords(columns.stream().map(this::header).toList(),
                columns.stream().map(this::longestWord).toList(), text("total.company"),
                List.of(text("pdf.signature.employee"), text("pdf.signature.supervisor")),
                (page, pages) -> text("pdf.page", String.valueOf(page), String.valueOf(pages)),
                new FileWords.DateStyle(date, dateTime, text("format.excelDate"), text("format.excelDateTime")));
    }

    /** The PDF subtitle: the period or year, and when the file was made in the company's time zone. */
    String subtitle(ReportKey report, ReportParameters parameters, Instant now, ZoneId zone) {
        String generated = text("pdf.generated", dateTime.format(now.atZone(zone)), zone.getId());
        if (report == ReportKey.LEAVE_BALANCES && parameters.year() != null) {
            return text("pdf.year", String.valueOf(parameters.year())) + " · " + generated;
        }
        if (parameters.from() != null && parameters.to() != null) {
            return period(parameters.from(), parameters.to()) + " · " + generated;
        }
        return generated;
    }

    /** A day, a calendar month in words ("November 2026", "Nëntor 2026"), else the first and last day. */
    String period(LocalDate from, LocalDate to) {
        if (from.equals(to)) {
            return date.format(from);
        }
        if (from.getDayOfMonth() == 1 && to.equals(from.with(TemporalAdjusters.lastDayOfMonth()))) {
            String month = text("month." + from.getMonthValue()) + " " + from.getYear();
            // It starts the line, so it starts with a capital even where months are written in lower case.
            return month.substring(0, 1).toUpperCase(locale) + month.substring(1);
        }
        return date.format(from) + " – " + date.format(to);
    }

    /** The longest single word of the column's codes in words, or empty for columns without codes. */
    private String longestWord(ReportColumn column) {
        String group = ReportCatalog.valueGroup(column.key());
        if (group == null) {
            return "";
        }
        return ReportCatalog.codes(group).stream().map(code -> word(group, code))
                .flatMap(words -> Arrays.stream(words.split(" ")))
                .max(Comparator.comparingInt(String::length)).orElse("");
    }

    /** A code in words; a code without words (newer than the bundles) stays as it is. */
    private String word(String group, String code) {
        String word = messages.getMessage("value." + group + "." + code, null, null, locale);
        return word != null ? word : code;
    }

    private String text(String key, Object... args) {
        return messages.getMessage(key, args, locale);
    }
}
