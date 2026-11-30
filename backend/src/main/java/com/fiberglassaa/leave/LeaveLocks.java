package com.fiberglassaa.leave;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Database helpers for leave writes: a per-employee transaction lock, so balance checks and inserts of
 * concurrent requests of one employee run one after the other, and the yearly request number sequence.
 */
@Component
class LeaveLocks {

    /** First key of the two-key advisory lock: identifies "leave of one employee". */
    private static final int LEAVE_LOCK_SPACE = 4_001;

    private final JdbcTemplate jdbc;

    LeaveLocks(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Waits for and holds the employee's leave lock until the current transaction ends. */
    void lockEmployee(UUID employeeId) {
        jdbc.queryForObject("select 1 from pg_advisory_xact_lock(?, ?)", Integer.class, LEAVE_LOCK_SPACE,
                employeeId.hashCode());
    }

    /**
     * Next request number of the year, e.g. {@code L-2026-0418}. The counter row stays locked until the
     * transaction ends, so concurrent submissions never share a number.
     */
    String nextRequestNumber(int year) {
        Integer number = jdbc.queryForObject("""
                insert into leave_request_counters (year, last_number) values (?, 1)
                on conflict (year) do update set last_number = leave_request_counters.last_number + 1
                returning last_number""", Integer.class, year);
        return "L-%d-%04d".formatted(year, number);
    }
}
