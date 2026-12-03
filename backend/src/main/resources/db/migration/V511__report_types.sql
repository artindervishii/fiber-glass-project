-- The remaining report types of the drawn catalog.
alter table report_exports drop constraint ck_report_exports_report;
alter table report_exports add constraint ck_report_exports_report check (report in ('TIMESHEET_SUMMARY',
    'ATTENDANCE_SESSIONS', 'LEAVE_REQUESTS', 'LEAVE_BALANCES', 'WORKING_HOURS', 'OVERTIME', 'BREAK_DURATIONS',
    'MONTHLY_TIMESHEETS', 'ABSENCES', 'TEAM_HOURS', 'PROJECT_HOURS', 'PAYROLL_PREPARATION'));
