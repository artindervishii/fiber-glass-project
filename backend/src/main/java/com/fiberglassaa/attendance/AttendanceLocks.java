package com.fiberglassaa.attendance;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Per-employee row lock. Everything that changes an employee's attendance (sync batches, corrections,
 * supervisor decisions, scheduled stops) takes it first, so concurrent requests for the same employee
 * run one after another while different employees never wait for each other. Held until the
 * surrounding transaction ends.
 */
@Component
class AttendanceLocks {

    private final JdbcTemplate jdbc;

    AttendanceLocks(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void lock(UUID employeeId) {
        jdbc.update("insert into attendance_employee_locks (employee_id) values (?) on conflict do nothing", employeeId);
        jdbc.queryForObject("select employee_id from attendance_employee_locks where employee_id = ? for update",
                UUID.class, employeeId);
    }
}
