-- Phase 4 dashboard alerts: expiring and expired qualifications, briefings with overdue recipients, and submitted
-- site reports with obstructions or incidents. They go to the holders of a global permission (qualifications.manage,
-- briefings.manage, sitereports.read), decided when the alert is read, like the review alerts. A qualification alert
-- names its employee; briefing and site report alerts name nobody.
alter table admin_alerts add column global_permission varchar(60);

alter table admin_alerts drop constraint ck_admin_alerts_audience;
alter table admin_alerts add constraint ck_admin_alerts_audience check (
    (employee_id is not null and permission is not null and global_permission is null)
    or (employee_id is null and permission is null and global_permission is null and recipient_user_id is not null)
    or (permission is null and recipient_user_id is null and global_permission is not null));
alter table admin_alerts add constraint ck_admin_alerts_global_permission check (global_permission in (
    'QUALIFICATIONS_MANAGE', 'BRIEFINGS_MANAGE', 'SITEREPORTS_READ'));

alter table admin_alerts drop constraint ck_admin_alerts_type;
alter table admin_alerts add constraint ck_admin_alerts_type check (type in ('LEAVE_REQUEST_SUBMITTED',
    'CORRECTION_SUBMITTED', 'ATTENDANCE_NEEDS_REVIEW', 'SYNC_PROBLEM', 'MISSED_CLOCK_OUT', 'WEEK_REOPENED',
    'REPORT_EXPORT_READY', 'REPORT_EXPORT_FAILED', 'QUALIFICATION_EXPIRING', 'QUALIFICATION_EXPIRED',
    'BRIEFING_OVERDUE', 'SITE_REPORT_ISSUES'));
alter table admin_alerts drop constraint ck_admin_alerts_category;
alter table admin_alerts add constraint ck_admin_alerts_category check (category in ('REQUESTS', 'ATTENDANCE',
    'SYSTEM', 'COMPLIANCE'));
alter table admin_alerts drop constraint ck_admin_alerts_target;
alter table admin_alerts add constraint ck_admin_alerts_target check (target_type in ('LEAVE_REQUEST',
    'TIME_CORRECTION', 'ATTENDANCE_EVENT', 'EMPLOYEE_DAY', 'EMPLOYEE_WEEK', 'REPORT_EXPORT', 'QUALIFICATION',
    'BRIEFING', 'SITE_REPORT'));

create index ix_admin_alerts_global_permission on admin_alerts (global_permission)
    where global_permission is not null;
