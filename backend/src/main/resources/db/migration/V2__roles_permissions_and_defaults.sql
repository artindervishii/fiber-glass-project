-- System roles, the permission catalogue, role mappings and the default company configuration.
-- Scoped permissions end in .self / .team / .all: .team means "employees in teams I supervise".
-- A wider scope includes the narrower ones (all > team > self).

insert into roles (code, name, description, system) values
    ('SUPER_ADMIN', 'Super administrator', 'Full access, including medical documents and role management.', true),
    ('ADMIN', 'Administrator', 'Manages the organisation, employees and policies. No medical documents.', true),
    ('HR_MANAGER', 'HR manager', 'Manages employees, leave, corrections and medical certificates.', true),
    ('SUPERVISOR', 'Supervisor', 'Sees and approves records of the teams they supervise.', true),
    ('PAYROLL', 'Payroll / accounting', 'Reads working hours and leave of all employees.', true),
    ('EMPLOYEE', 'Employee', 'Self-service: own attendance, hours, corrections, leave and documents.', true);

insert into permissions (code, description) values
    ('employees.read.self', 'Read own employee profile'),
    ('employees.read.team', 'Read profiles of employees in supervised teams'),
    ('employees.read.all', 'Read all employee profiles'),
    ('employees.manage', 'Create, update, activate and deactivate employees; reset passwords; assign roles'),
    ('roles.manage', 'Create and edit roles and their permissions'),
    ('teams.manage', 'Manage teams, members and supervisors'),
    ('projects.manage', 'Manage projects, job sites and employee assignments'),
    ('schedules.manage', 'Manage work schedules and public holidays'),
    ('settings.manage', 'Edit company settings and business policies'),
    ('attendance.record', 'Record own attendance (start, break, stop)'),
    ('attendance.read.self', 'Read own attendance'),
    ('attendance.read.team', 'Read attendance of supervised teams, including locations'),
    ('attendance.read.all', 'Read attendance of all employees, including locations'),
    ('attendance.resolve.team', 'Resolve attendance events that need review in supervised teams'),
    ('attendance.resolve.all', 'Resolve attendance events that need review for all employees'),
    ('timesheets.read.self', 'Read own working hours'),
    ('timesheets.read.team', 'Read working hours of supervised teams'),
    ('timesheets.read.all', 'Read working hours of all employees'),
    ('corrections.request', 'Submit and cancel own time correction requests'),
    ('corrections.read.self', 'Read own time correction requests'),
    ('corrections.read.team', 'Read time correction requests of supervised teams'),
    ('corrections.read.all', 'Read all time correction requests'),
    ('corrections.approve.team', 'Approve or reject time corrections of supervised teams'),
    ('corrections.approve.all', 'Approve or reject all time corrections'),
    ('leave.request', 'Submit and cancel own leave requests'),
    ('leave.read.self', 'Read own leave balance and requests'),
    ('leave.read.team', 'Read leave of supervised teams'),
    ('leave.read.all', 'Read leave of all employees'),
    ('leave.approve.team', 'Approve or reject leave of supervised teams'),
    ('leave.approve.all', 'Approve or reject all leave requests'),
    ('leave.balances.manage.all', 'Edit leave entitlements and carry-over of all employees'),
    ('documents.upload', 'Upload own documents such as medical certificates'),
    ('documents.medical.read.team', 'Open medical documents of supervised teams'),
    ('documents.medical.read.all', 'Open medical documents of all employees'),
    ('announcements.publish', 'Publish company announcements and team updates'),
    ('audit.read', 'Read the audit trail');

insert into role_permissions (role_id, permission_id)
select r.id, p.id
from roles r
join permissions p on p.code in (
    'employees.read.self', 'attendance.record', 'attendance.read.self', 'timesheets.read.self',
    'corrections.request', 'corrections.read.self', 'leave.request', 'leave.read.self', 'documents.upload')
where r.code = 'EMPLOYEE';

insert into role_permissions (role_id, permission_id)
select r.id, p.id
from roles r
join permissions p on p.code in (
    'employees.read.team', 'attendance.read.team', 'attendance.resolve.team', 'timesheets.read.team',
    'corrections.read.team', 'corrections.approve.team', 'leave.read.team', 'leave.approve.team')
where r.code = 'SUPERVISOR';

insert into role_permissions (role_id, permission_id)
select r.id, p.id
from roles r
join permissions p on p.code in (
    'employees.read.all', 'employees.manage', 'teams.manage', 'schedules.manage',
    'attendance.read.all', 'attendance.resolve.all', 'timesheets.read.all',
    'corrections.read.all', 'corrections.approve.all', 'leave.read.all', 'leave.approve.all',
    'leave.balances.manage.all', 'documents.medical.read.all', 'announcements.publish', 'audit.read')
where r.code = 'HR_MANAGER';

insert into role_permissions (role_id, permission_id)
select r.id, p.id
from roles r
join permissions p on p.code in (
    'employees.read.all', 'attendance.read.all', 'timesheets.read.all', 'corrections.read.all', 'leave.read.all')
where r.code = 'PAYROLL';

insert into role_permissions (role_id, permission_id)
select r.id, p.id
from roles r
join permissions p on p.code not like 'documents.medical.read.%'
where r.code = 'ADMIN';

insert into role_permissions (role_id, permission_id)
select r.id, p.id
from roles r
cross join permissions p
where r.code = 'SUPER_ADMIN';

-- Default work schedule: 40 h, Monday to Friday 8 h. Employees reference a schedule; admins can add others.
insert into work_schedules (id, name, description)
values ('0193a000-0000-7000-8000-000000000001', 'Full time 40 h (Mon–Fri)', 'Monday to Friday, 8 hours per day');

insert into work_schedule_days (work_schedule_id, day_of_week, target_minutes)
select '0193a000-0000-7000-8000-000000000001', d, 480
from generate_series(1, 5) as d;

insert into company_settings (
    id, company_name, company_city, support_phone, support_email,
    default_time_zone, default_holiday_region, default_language, default_work_schedule_id,
    break_after_minutes, break_required_minutes, extended_break_after_minutes, extended_break_required_minutes,
    min_break_seconds, daily_limit_minutes, near_limit_minutes, overtime_rule, large_clock_skew_minutes,
    annual_leave_days, leave_carry_over_expiry_month, leave_carry_over_expiry_day, leave_half_days_allowed,
    sick_certificate_required_from_day, sick_certificate_max_bytes)
values (
    1, 'fiberglass-aa GmbH', 'Leipzig', null, null,
    'Europe/Berlin', 'DE-SN', 'de', '0193a000-0000-7000-8000-000000000001',
    360, 30, 540, 45,
    60, 600, 570, 'AFTER_DAILY_TARGET', 10,
    26, 3, 31, false,
    1, 10485760);
