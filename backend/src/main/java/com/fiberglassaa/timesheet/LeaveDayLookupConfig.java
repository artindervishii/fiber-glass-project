package com.fiberglassaa.timesheet;

import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Until the leave module registers its {@link LeaveDayLookup} (leave.LeaveCalendarService), timesheets
 * are computed without leave days: nothing is credited and no day shows as leave.
 */
@Configuration(proxyBeanMethods = false)
class LeaveDayLookupConfig {

    @Bean
    @ConditionalOnMissingBean(LeaveDayLookup.class)
    LeaveDayLookup noLeaveDays() {
        return (employeeId, from, to) -> List.of();
    }
}
