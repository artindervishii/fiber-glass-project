package com.fiberglassaa.organization;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Company policy for other modules. Values are edited through /company-settings, never hardcoded. */
@Service
@Transactional(readOnly = true)
public class CompanySettingsService {

    private final CompanySettingsRepository settings;

    public CompanySettingsService(CompanySettingsRepository settings) {
        this.settings = settings;
    }

    public AttendancePolicy attendancePolicy() {
        return load().attendancePolicy();
    }

    public LeavePolicy leavePolicy() {
        return load().leavePolicy();
    }

    public SecurityPolicy securityPolicy() {
        return load().securityPolicy();
    }

    public CompanyProfile profile() {
        return load().profile();
    }

    /** Writes pending changes now, so the returned version is the one just stored. */
    /** Approving leave that takes a team below its minimum crew needs a reason. */
    public boolean staffingWarning() {
        return load().isStaffingWarning();
    }

    CompanySettings flush(CompanySettings changed) {
        return settings.saveAndFlush(changed);
    }

    CompanySettings load() {
        return settings.findById(CompanySettings.SINGLETON_ID)
                .orElseThrow(() -> new IllegalStateException("company_settings row 1 is missing"));
    }
}
