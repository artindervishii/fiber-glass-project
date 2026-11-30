package com.fiberglassaa.leave;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.jdbc.core.JdbcTemplate;

/** Inserts leave requests directly, for tests that need existing requests in a given state. */
final class LeaveTestData {

    private final JdbcTemplate jdbc;
    private UUID deciderUserId;

    LeaveTestData(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** A request over exactly the given (working) days; days listed in {@code unpaid} are unpaid. */
    UUID request(UUID employeeId, String type, String status, List<LocalDate> days, List<LocalDate> unpaid) {
        UUID id = UUID.randomUUID();
        LocalDate start = days.getFirst();
        LocalDate end = days.getLast();
        String number = "L-2099-" + (100000 + ThreadLocalRandom.current().nextInt(900000));
        int unpaidDays = "ANNUAL".equals(type) ? unpaid.size() : 0;
        boolean decided = "APPROVED".equals(status) || "REJECTED".equals(status);
        Timestamp now = Timestamp.from(Instant.now());
        UUID decider = decided ? decider() : null;
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id, cancelled_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                id, number, employeeId, type, start, end, days.size(), unpaidDays, status, now,
                decided ? now : null, decider, "CANCELLED".equals(status) ? now : null);
        for (LocalDate day : days) {
            boolean paid = !"UNPAID".equals(type) && !unpaid.contains(day);
            jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, ?)",
                    id, day, paid);
        }
        return id;
    }

    UUID request(UUID employeeId, String type, String status, List<LocalDate> days) {
        return request(employeeId, type, status, days, List.of());
    }

    private UUID decider() {
        if (deciderUserId == null) {
            deciderUserId = UUID.randomUUID();
            jdbc.update("insert into users (id, password_hash, status) values (?, 'not-a-hash', 'ACTIVE')",
                    deciderUserId);
        }
        return deciderUserId;
    }
}
