package com.fiberglassaa.attendance;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Once-per-session alerts of the scheduled jobs. Claiming an alert decides who publishes it. */
@Component
class AttendanceAlerts {

    static final String DAILY_LIMIT_REACHED = "DAILY_LIMIT_REACHED";
    static final String MISSED_CLOCK_OUT = "MISSED_CLOCK_OUT";

    record MissedClockOut(UUID sessionId, UUID employeeId, LocalDate workDate) {
    }

    private final JdbcTemplate jdbc;

    AttendanceAlerts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** True when this caller claimed the alert and must publish it; false when it was claimed before. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean claim(UUID sessionId, String kind, Instant now) {
        return jdbc.update("""
                insert into attendance_alerts (session_id, kind, created_at) values (?, ?, ?)
                on conflict do nothing""", sessionId, kind, Timestamp.from(now)) == 1;
    }

    /** Sessions without a clock-out that have not been announced yet. */
    @Transactional(readOnly = true)
    public List<MissedClockOut> unannouncedMissedClockOuts() {
        return jdbc.query("""
                select s.id, s.employee_id, s.work_date from work_sessions s
                where (s.end_kind = 'AUTO_STOPPED' or s.overdue)
                  and not exists (select 1 from attendance_alerts a where a.session_id = s.id and a.kind = ?)
                order by s.work_date""",
                (rs, row) -> new MissedClockOut(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                        rs.getObject(3, LocalDate.class)),
                MISSED_CLOCK_OUT);
    }
}
