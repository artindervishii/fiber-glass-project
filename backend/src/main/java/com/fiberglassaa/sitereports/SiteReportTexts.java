package com.fiberglassaa.sitereports;

import com.fiberglassaa.sitereports.api.SiteReportUpdateRequest;
import com.fiberglassaa.sitereports.api.SiteReportWeather;
import org.jspecify.annotations.Nullable;

/**
 * Normalises what the app sends: line breaks as {@code \n}, outer blanks trimmed, blank texts absent, quantities
 * with two decimals (validation allows no more).
 */
final class SiteReportTexts {

    private SiteReportTexts() {
    }

    static SiteReport.Content content(SiteReportUpdateRequest request) {
        SiteReportWeather weather = request.weather();
        return new SiteReport.Content(weather == null ? null : weather.condition(),
                weather == null ? null : weather.temperatureC(), clean(request.workPerformed()),
                request.quantities().stream()
                        .map(quantity -> new SiteReportQuantityRow(quantity.activity().strip(),
                                quantity.quantity().setScale(2), quantity.unit()))
                        .toList(),
                clean(request.obstructions()), clean(request.incidents()), clean(request.notes()));
    }

    static @Nullable String clean(@Nullable String text) {
        if (text == null) {
            return null;
        }
        String normalized = text.replace("\r\n", "\n").replace('\r', '\n').strip();
        return normalized.isEmpty() ? null : normalized;
    }
}
