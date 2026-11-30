package com.fiberglassaa.scheduling;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.scheduling.api.CreatePublicHolidayRequest;
import com.fiberglassaa.scheduling.api.PublicHolidayResponse;
import com.fiberglassaa.scheduling.api.UpdatePublicHolidayRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/public-holidays")
@Tag(name = "Public holidays", description = "Holidays per region. Reading needs authentication; changes require schedules.manage.")
public class PublicHolidayController {

    private final PublicHolidayService holidays;

    public PublicHolidayController(PublicHolidayService holidays) {
        this.holidays = holidays;
    }

    @GetMapping
    @Operation(summary = "List public holidays", description = "Ordered by date.")
    public List<PublicHolidayResponse> listPublicHolidays(
            @Parameter(description = "Defaults to the company's holiday region.", example = "DE-SN") @RequestParam(required = false) @Nullable String region,
            @Parameter(description = "Defaults to the current year.", example = "2026") @RequestParam(required = false) @Nullable Integer year) {
        return holidays.list(region, year);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a public holiday")
    public PublicHolidayResponse createPublicHoliday(@Valid @RequestBody CreatePublicHolidayRequest request) {
        return holidays.create(request);
    }

    @PutMapping("/{holidayId}")
    @Operation(summary = "Update a public holiday")
    public PublicHolidayResponse updatePublicHoliday(@PathVariable UUID holidayId,
                                                     @Valid @RequestBody UpdatePublicHolidayRequest request) {
        return holidays.update(holidayId, request);
    }

    @DeleteMapping("/{holidayId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a public holiday")
    public void deletePublicHoliday(@PathVariable UUID holidayId) {
        holidays.delete(holidayId);
    }
}
