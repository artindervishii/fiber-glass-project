package com.fiberglassaa.sitereports;

import com.fiberglassaa.sitereports.api.QuantityUnit;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;

/** One work quantity of a report (table {@code site_report_quantities}, ordered by position). */
@Embeddable
record SiteReportQuantityRow(
        @Column(nullable = false, length = 120) String activity,
        @Column(nullable = false, precision = 9, scale = 2) BigDecimal quantity,
        @Enumerated(EnumType.STRING) @Column(nullable = false, length = 12) QuantityUnit unit) {
}
