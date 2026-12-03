package com.fiberglassaa.reports;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * {@code app.reports.*}.
 *
 * @param storagePath directory for generated files, outside any web root ({@code REPORT_STORAGE_PATH})
 * @param retention   how long a generated file is kept
 * @param workers     exports generated at the same time
 * @param staleAfter  a RUNNING export older than this is treated as lost (e.g. the server restarted) and fails
 * @param historyPath the dashboard page of the export history, linked from scheduled-export emails
 * @param filePrefix  the start of every export's file name, e.g. {@code fiberglass-aa_timesheets_2026-11.csv}
 */
@ConfigurationProperties("app.reports")
public record ReportProperties(@DefaultValue("./data/reports") String storagePath,
                               @DefaultValue("30d") Duration retention,
                               @DefaultValue("2") int workers,
                               @DefaultValue("30m") Duration staleAfter,
                               @DefaultValue("/reports/exports") String historyPath,
                               @DefaultValue("fiberglass-aa") String filePrefix) {
}
