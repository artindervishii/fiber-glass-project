package com.fiberglassaa.reports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.timesheet.api.DayStatus;
import com.fiberglassaa.timesheet.api.DayType;
import com.fiberglassaa.timesheet.api.SessionFlag;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.text.MessageFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** The report bundles: the same keys in every language, words for everything files write, and the language rule. */
class ReportMessagesTest {

    private static final ReportMessages MESSAGES = new ReportMessages();

    /** Every code a column of each value group can hold. */
    private static final Map<String, List<String>> CODES = Map.of(
            "dayType", names(DayType.values()),
            "approval", concat(names(WeekReviewStatus.values()), List.of("PARTLY_APPROVED", "NOT_APPROVED")),
            "marks", concat(names(DayStatus.values()), names(SessionFlag.values())),
            "status", concat(List.of("COMPLETE", "IN_PROGRESS", "MISSING_CLOCK_OUT"),
                    names(LeaveRequestStatus.values())),
            "leaveType", names(LeaveType.values()),
            "absence", concat(names(LeaveType.values()), List.of("NO_RECORD")),
            "location", names(LocationStatus.values()));

    @Test
    void theThreeBundlesHaveTheSameKeys() throws IOException {
        Set<String> english = bundle("en").stringPropertyNames();

        assertThat(new TreeSet<>(bundle("de").stringPropertyNames())).isEqualTo(new TreeSet<>(english));
        assertThat(new TreeSet<>(bundle("sq").stringPropertyNames())).isEqualTo(new TreeSet<>(english));
    }

    @ParameterizedTest
    @ValueSource(strings = {"en", "de", "sq"})
    void everyTextIsAValidMessageFormatThatIsNotBlank(String language) throws IOException {
        Properties bundle = bundle(language);

        for (String key : bundle.stringPropertyNames()) {
            String text = bundle.getProperty(key);
            assertThat(text).as(key).isNotBlank();
            assertThat(new MessageFormat(text, Locale.of(language)).format(new Object[] {"a", "b"})).as(key)
                    .isNotBlank();
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"en", "de", "sq"})
    void everyReportColumnAndCodeHasWords(String language) throws IOException {
        Properties bundle = bundle(language);

        for (ReportKey report : ReportKey.values()) {
            assertThat(bundle).containsKey("report." + report.name());
            String slug = bundle.getProperty("file." + report.name());
            assertThat(slug).as("file name of %s", report).matches("[a-z0-9]+(-[a-z0-9]+)*");
            for (ReportColumn column : ReportCatalog.columns(report)) {
                assertThat(bundle).as("%s header", column.key()).containsKey("column." + column.key());
                String group = ReportCatalog.valueGroup(column.key());
                if (group != null) {
                    assertThat(CODES).as("codes of group %s", group).containsKey(group);
                }
            }
        }
        CODES.forEach((group, codes) -> {
            assertThat(ReportCatalog.codes(group)).as("codes of %s", group).containsExactlyInAnyOrderElementsOf(codes);
            codes.forEach(code ->
                    assertThat(bundle).as("value.%s.%s", group, code).containsKey("value." + group + "." + code));
        });
        for (int month = 1; month <= 12; month++) {
            assertThat(bundle).containsKey("month." + month);
        }
    }

    @Test
    void sheetNamesFitExcel() {
        for (String language : ReportMessages.LANGUAGES) {
            ReportText text = MESSAGES.text(language);
            for (ReportKey report : ReportKey.values()) {
                assertThat(text.title(report)).as("%s in %s", report, language).hasSizeLessThanOrEqualTo(31)
                        .doesNotContainPattern("[\\[\\]:*?/\\\\]");
            }
            assertThat(text.fileWords(List.of()).companyTotal()).hasSizeLessThanOrEqualTo(31);
        }
    }

    @Test
    void theRequestedLanguageWinsThenTheSavedOneThenEnglish() {
        assertThat(ReportMessages.resolve("sq", "de")).isEqualTo("sq");
        assertThat(ReportMessages.resolve(null, "de")).isEqualTo("de");
        assertThat(ReportMessages.resolve(null, "sq")).isEqualTo("sq");
        assertThat(ReportMessages.resolve("fr", "de")).isEqualTo("de");
        assertThat(ReportMessages.resolve(null, null)).isEqualTo("en");
        assertThat(ReportMessages.resolve(null, "it")).isEqualTo("en");
        assertThat(MESSAGES.text(null).language()).isEqualTo("en");
        assertThat(MESSAGES.text("DE").language()).isEqualTo("en");
    }

    @Test
    void cellsShowCodesInWordsAndKeepEverythingElse() {
        ReportText albanian = MESSAGES.text("sq");
        ReportColumn dayType = new ReportColumn("dayType", ReportColumnType.TEXT);
        ReportColumn flags = new ReportColumn("flags", ReportColumnType.TEXT);
        ReportColumn location = new ReportColumn("startLocationStatus", ReportColumnType.TEXT);
        ReportColumn name = new ReportColumn("employeeName", ReportColumnType.TEXT);
        ReportColumn tooShort = new ReportColumn("breakTooShort", ReportColumnType.BOOLEAN);
        ReportColumn worked = new ReportColumn("workedMinutes", ReportColumnType.MINUTES);

        assertThat(albanian.cell(dayType, "WEEKEND")).isEqualTo("Fundjavë");
        assertThat(albanian.cell(flags, "CORRECTED,CROSSES_MIDNIGHT")).isEqualTo("Korrigjuar, Kalon mesnatën");
        assertThat(albanian.cell(location, "PERMISSION_DENIED")).isEqualTo("Pa leje");
        assertThat(albanian.cell(tooShort, true)).isEqualTo("Po");
        assertThat(albanian.cell(tooShort, false)).isEqualTo("Jo");
        assertThat(albanian.cell(name, "COMPLETE")).isEqualTo("COMPLETE");
        assertThat(albanian.cell(name, ReportLayout.TotalLabel.COMPANY)).isEqualTo("Totali i kompanisë");
        assertThat(albanian.cell(worked, 480)).isEqualTo(480);
        assertThat(albanian.cell(dayType, null)).isNull();
        // A code newer than the bundles stays readable as the code.
        assertThat(albanian.cell(dayType, "SHUTDOWN_DAY")).isEqualTo("SHUTDOWN_DAY");
        assertThat(MESSAGES.text("de").cell(new ReportColumn("approvalStatus", ReportColumnType.TEXT),
                "PARTLY_APPROVED")).isEqualTo("Teilweise freigegeben");
    }

    @Test
    void subtitlesNameThePeriodAndWhenTheFileWasMade() {
        Instant now = Instant.parse("2026-12-10T13:05:00Z");
        ZoneId berlin = ZoneId.of("Europe/Berlin");
        ReportParameters november = parameters(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30), null);
        ReportParameters range = parameters(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 20), null);

        assertThat(MESSAGES.text("sq").subtitle(ReportKey.WORKING_HOURS, november, now, berlin))
                .isEqualTo("Nëntor 2026 · Krijuar më 10.12.2026 14:05 (Europe/Berlin)");
        assertThat(MESSAGES.text("de").subtitle(ReportKey.WORKING_HOURS, range, now, berlin))
                .isEqualTo("03.11.2026 – 20.11.2026 · Erstellt am 10.12.2026 14:05 (Europe/Berlin)");
        assertThat(MESSAGES.text("en").subtitle(ReportKey.LEAVE_BALANCES, parameters(null, null, 2026), now, berlin))
                .isEqualTo("Year 2026 · Generated on 10/12/2026 14:05 (Europe/Berlin)");
        assertThat(MESSAGES.text("de").period(LocalDate.of(2026, 3, 1), LocalDate.of(2026, 3, 31)))
                .isEqualTo("März 2026");
        assertThat(MESSAGES.text("sq").period(LocalDate.of(2026, 11, 24), LocalDate.of(2026, 11, 24)))
                .isEqualTo("24.11.2026");
    }

    private static ReportParameters parameters(LocalDate from, LocalDate to, Integer year) {
        return new ReportParameters(from, to, null, null, null, null, null, null, year, null, null);
    }

    private static Properties bundle(String language) throws IOException {
        String name = "reports/messages" + (language.equals("en") ? "" : "_" + language) + ".properties";
        Properties properties = new Properties();
        try (InputStream in = ReportMessagesTest.class.getClassLoader().getResourceAsStream(name)) {
            assertThat(in).as(name).isNotNull();
            properties.load(new InputStreamReader(in, StandardCharsets.UTF_8));
        }
        return properties;
    }

    private static List<String> names(Enum<?>[] values) {
        return Arrays.stream(values).map(Enum::name).toList();
    }

    private static List<String> concat(List<String> first, List<String> second) {
        return Stream.concat(first.stream(), second.stream()).distinct().toList();
    }
}
