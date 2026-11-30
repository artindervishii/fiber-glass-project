package com.fiberglassaa.attendance;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.timesheet.LeaveDayLookup;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.event.RecordApplicationEvents;

/**
 * Shared setup for the attendance, timesheet and correction integration tests: one application context
 * with a movable clock, the leave lookup mocked until the leave module provides it, and recorded events.
 */
@IntegrationTest
@RecordApplicationEvents
@Import({AttendanceIntegrationTestBase.ClockConfig.class, AttendanceTestClient.class})
public abstract class AttendanceIntegrationTestBase {

    @TestConfiguration(proxyBeanMethods = false)
    static class ClockConfig {

        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock();
        }
    }

    @Autowired
    protected MutableClock clock;

    @Autowired
    protected AttendanceTestClient api;

    @Autowired
    protected TestData data;

    @Autowired
    protected JdbcTemplate jdbc;

    @MockitoBean
    protected LeaveDayLookup leaveDays;

    /** A job site of an ACTIVE project the employee is assigned to from 2026-01-01. */
    protected UUID assignedJobSite(UUID employeeId) {
        UUID project = data.project(TestData.unique("P"), "ACTIVE");
        UUID site = data.jobSite(project, TestData.unique("Lot"), true);
        data.assignment(employeeId, project, site, LocalDate.of(2026, 1, 1), null);
        return site;
    }

    protected String statusOf(UUID eventId) {
        return jdbc.queryForObject("select status from attendance_events where id = ?", String.class, eventId);
    }

    protected int count(String sql, Object... args) {
        Integer count = jdbc.queryForObject(sql, Integer.class, args);
        return count == null ? 0 : count;
    }
}
