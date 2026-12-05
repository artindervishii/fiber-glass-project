package com.fiberglassaa.qualifications;

import com.fiberglassaa.common.events.QualificationExpiryDue;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.qualifications.QualificationMapper.Evaluated;
import com.fiberglassaa.qualifications.api.QualificationStatus;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The daily qualification check: once when a current record becomes EXPIRING_SOON and once when it is EXPIRED, the
 * employee gets a notification and holders of qualifications.manage a dashboard alert. "Today" is each employee's
 * own; the flags on the record make a second run (the same day, or after a restart) send nothing again, and a changed
 * expiry date clears them. The flags are set without a version change, so an edit open in the dashboard still saves.
 * A record that is already expired when first seen only reports the expiry. Only the current record per active
 * employee and active type counts, so a renewed certificate silences the old one.
 */
@Component
class QualificationReminders {

    private static final Logger log = LoggerFactory.getLogger(QualificationReminders.class);

    private final QualificationRepository qualifications;
    private final QualificationTypeRepository types;
    private final EmployeeDirectory employees;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    QualificationReminders(QualificationRepository qualifications, QualificationTypeRepository types,
                           EmployeeDirectory employees, ApplicationEventPublisher events, Clock clock) {
        this.qualifications = qualifications;
        this.types = types;
        this.employees = employees;
        this.events = events;
        this.clock = clock;
    }

    /** Runs at the configured time; safe to run more often (e.g. hourly for employees in other time zones). */
    @Scheduled(cron = "${app.qualifications.reminder-cron:0 0 6 * * *}")
    @Transactional
    public void scheduled() {
        int sent = run();
        if (sent > 0) {
            log.info("Qualification reminders sent for {} records", sent);
        }
    }

    /** Checks every record with an expiry date that still waits for a reminder; returns how many were sent. */
    @Transactional
    public int run() {
        List<Qualification> waiting = qualifications.findPendingReminders();
        if (waiting.isEmpty()) {
            return 0;
        }
        Set<UUID> employeeIds = waiting.stream().map(Qualification::getEmployeeId).collect(Collectors.toSet());
        Map<UUID, QualificationType> typesById = new HashMap<>();
        types.findAll().forEach(type -> typesById.put(type.getId(), type));
        Map<UUID, EmployeeInfo> people = employees.findAll(employeeIds);
        List<Evaluated> rows = new ArrayList<>();
        for (Qualification record : qualifications.findByEmployeeIdIn(employeeIds)) {
            QualificationType type = typesById.get(record.getTypeId());
            EmployeeInfo employee = people.get(record.getEmployeeId());
            if (type != null && employee != null) {
                rows.add(Evaluated.of(record, type, employee, clock));
            }
        }
        Instant now = clock.instant();
        int sent = 0;
        for (Evaluated row : QualificationService.currentRecords(rows)) {
            Qualification record = row.qualification();
            LocalDate expiresOn = record.getExpiresOn();
            if (expiresOn == null) {
                continue;
            }
            boolean expired = row.status() == QualificationStatus.EXPIRED && record.getExpiredNotifiedAt() == null;
            boolean expiring = row.status() == QualificationStatus.EXPIRING_SOON
                    && record.getExpiringNotifiedAt() == null;
            int marked = expired ? qualifications.markExpiredNotified(record.getId(), expiresOn, now)
                    : expiring ? qualifications.markExpiringNotified(record.getId(), expiresOn, now) : 0;
            if (marked == 1) {
                events.publishEvent(new QualificationExpiryDue(record.getId(), record.getEmployeeId(),
                        row.type().getName(), expiresOn, expired));
                sent++;
            }
        }
        return sent;
    }
}
