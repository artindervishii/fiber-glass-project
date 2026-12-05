package com.fiberglassaa.qualifications;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.qualifications.api.QualificationResponse;
import com.fiberglassaa.qualifications.api.QualificationStatus;
import com.fiberglassaa.qualifications.api.QualificationTypeResponse;
import java.time.Clock;
import java.time.LocalDate;

/** Entities to responses; the status is computed here for the employee's today. */
final class QualificationMapper {

    private QualificationMapper() {
    }

    static QualificationTypeResponse toResponse(QualificationType type, boolean inUse) {
        return new QualificationTypeResponse(type.getId(), type.getName(), type.getDescription(),
                type.getDefaultValidityMonths(), type.getReminderDays(), type.isActive(), inUse, type.getVersion());
    }

    static IdName ref(QualificationType type) {
        return new IdName(type.getId(), type.getName());
    }

    /** A record with its type and employee, and its status on the employee's today. */
    record Evaluated(Qualification qualification, QualificationType type, EmployeeInfo employee,
                     QualificationStatus status) {

        static Evaluated of(Qualification qualification, QualificationType type, EmployeeInfo employee, Clock clock) {
            LocalDate today = employee.today(clock);
            return new Evaluated(qualification, type, employee, QualificationStatusCalculator.status(
                    qualification.getExpiresOn(), type.getReminderDays(), today));
        }

        QualificationResponse toResponse(Clock clock) {
            Qualification q = qualification;
            return new QualificationResponse(q.getId(), employee.toRef(), ref(type), q.getIssuedOn(), q.getExpiresOn(),
                    status, QualificationStatusCalculator.daysUntilExpiry(q.getExpiresOn(), employee.today(clock)),
                    q.getCertificateNumber(), q.getIssuer(), q.getNotes(), q.getDocumentId(), q.getCreatedAt(),
                    q.getUpdatedAt(), q.getVersion());
        }
    }
}
