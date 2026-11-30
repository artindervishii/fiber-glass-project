package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.organization.api.OvertimeRule;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

@IntegrationTest
class CompanySettingsServiceTest {

    @Autowired
    CompanySettingsService settings;

    @Test
    void defaultPolicyMatchesTheApprovedBusinessDefaults() {
        AttendancePolicy attendance = settings.attendancePolicy();
        assertThat(attendance.breakAfterMinutes()).isEqualTo(360);
        assertThat(attendance.breakRequiredMinutes()).isEqualTo(30);
        assertThat(attendance.extendedBreakAfterMinutes()).isEqualTo(540);
        assertThat(attendance.extendedBreakRequiredMinutes()).isEqualTo(45);
        assertThat(attendance.minBreakSeconds()).isEqualTo(60);
        assertThat(attendance.dailyLimitMinutes()).isEqualTo(600);
        assertThat(attendance.nearLimitMinutes()).isEqualTo(570);
        assertThat(attendance.overtimeRule()).isEqualTo(OvertimeRule.AFTER_WEEKLY_TARGET);
        assertThat(attendance.locationRequiredToStart()).isTrue();
        assertThat(attendance.autoStopUnconfirmedAtMidnight()).isTrue();

        LeavePolicy leave = settings.leavePolicy();
        assertThat(leave.annualLeaveDays()).isEqualTo(26);
        assertThat(leave.carryOverExpiryMonth()).isEqualTo(3);
        assertThat(leave.carryOverExpiryDay()).isEqualTo(31);
        assertThat(leave.sickCertificateRequiredFromDay()).isEqualTo(1);
        assertThat(leave.sickCertificateMaxBytes()).isEqualTo(10 * 1024 * 1024);
        assertThat(leave.sickCertificateDueWorkingDays()).isEqualTo(1);

        assertThat(settings.profile().defaultTimeZone()).isEqualTo("Europe/Berlin");
        assertThat(settings.profile().defaultHolidayRegion()).isEqualTo("DE-SN");
    }
}
