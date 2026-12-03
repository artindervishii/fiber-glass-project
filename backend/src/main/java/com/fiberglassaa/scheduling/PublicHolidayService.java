package com.fiberglassaa.scheduling;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.organization.CompanyProfile;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.scheduling.api.CreatePublicHolidayRequest;
import com.fiberglassaa.scheduling.api.PublicHolidayResponse;
import com.fiberglassaa.scheduling.api.UpdatePublicHolidayRequest;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Public holidays per region. Any signed-in user may read them; changes need schedules.manage. */
@Service
public class PublicHolidayService {

    private final PublicHolidayRepository holidays;
    private final CompanySettingsService companySettings;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public PublicHolidayService(PublicHolidayRepository holidays, CompanySettingsService companySettings,
                                AccessScope accessScope, AuditService audit, Clock clock) {
        this.holidays = holidays;
        this.companySettings = companySettings;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<PublicHolidayResponse> list(@Nullable String region, @Nullable Integer year) {
        CompanyProfile company = companySettings.profile();
        String effectiveRegion = Objects.requireNonNullElse(region, company.defaultHolidayRegion());
        int effectiveYear = year != null ? year : LocalDate.now(clock.withZone(ZoneId.of(company.defaultTimeZone()))).getYear();
        return holidays.findByRegionAndDateBetweenOrderByDate(effectiveRegion, LocalDate.of(effectiveYear, 1, 1),
                LocalDate.of(effectiveYear, 12, 31)).stream().map(PublicHolidayService::toResponse).toList();
    }

    @Transactional
    public PublicHolidayResponse create(CreatePublicHolidayRequest request) {
        accessScope.require(GlobalPermission.SCHEDULES_MANAGE);
        if (holidays.existsByRegionAndDate(request.region(), request.date())) {
            throw ApiException.conflict("A holiday already exists on this date in this region.");
        }
        PublicHoliday holiday = holidays.save(new PublicHoliday(request.region(), request.date(), request.name().strip(),
                clock.instant()));
        audit.record("PUBLIC_HOLIDAY_CREATED", "PUBLIC_HOLIDAY", holiday.getId(), null,
                Map.of("region", holiday.getRegion(), "date", holiday.getDate()));
        return toResponse(holiday);
    }

    @Transactional
    public PublicHolidayResponse update(UUID holidayId, UpdatePublicHolidayRequest request) {
        accessScope.require(GlobalPermission.SCHEDULES_MANAGE);
        PublicHoliday holiday = load(holidayId);
        Versions.require(holiday.getVersion(), request.version());
        if (!holiday.getDate().equals(request.date()) && holidays.existsByRegionAndDate(holiday.getRegion(), request.date())) {
            throw ApiException.conflict("A holiday already exists on this date in this region.");
        }
        holiday.update(request.date(), request.name().strip(), clock.instant());
        holidays.saveAndFlush(holiday);
        audit.record("PUBLIC_HOLIDAY_UPDATED", "PUBLIC_HOLIDAY", holidayId, null, Map.of("date", request.date()));
        return toResponse(holiday);
    }

    @Transactional
    public void delete(UUID holidayId) {
        accessScope.require(GlobalPermission.SCHEDULES_MANAGE);
        PublicHoliday holiday = load(holidayId);
        holidays.delete(holiday);
        audit.record("PUBLIC_HOLIDAY_DELETED", "PUBLIC_HOLIDAY", holidayId, null,
                Map.of("region", holiday.getRegion(), "date", holiday.getDate()));
    }

    private PublicHoliday load(UUID holidayId) {
        return holidays.findById(holidayId).orElseThrow(() -> ApiException.notFound("Public holiday not found."));
    }

    private static PublicHolidayResponse toResponse(PublicHoliday holiday) {
        return new PublicHolidayResponse(holiday.getId(), holiday.getRegion(), holiday.getDate(), holiday.getName(),
                holiday.getVersion());
    }
}
