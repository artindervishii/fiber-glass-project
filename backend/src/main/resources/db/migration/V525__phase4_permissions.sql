-- Phase 4: qualifications, safety briefings and daily site reports. Default grants follow the phase-4 contract;
-- administrators change them in Settings > Roles. SUPER_ADMIN holds every permission.

insert into permissions (code, description) values
    ('qualifications.read.self', 'Read own qualifications and certificates'),
    ('qualifications.read.team', 'Read qualifications of supervised teams'),
    ('qualifications.read.all', 'Read qualifications of all employees'),
    ('qualifications.manage', 'Manage qualification types and employees'' qualification records'),
    ('briefings.read.team', 'See which members of supervised teams confirmed safety briefings'),
    ('briefings.read.all', 'See which employees confirmed safety briefings'),
    ('briefings.manage', 'Write, publish, remind, archive and export safety briefings'),
    ('sitereports.write', 'Write daily site reports for assigned job sites'),
    ('sitereports.read', 'Read daily site reports'),
    ('sitereports.manage', 'Reopen submitted daily site reports');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r join permissions p on p.code = 'qualifications.read.self'
where r.code in ('EMPLOYEE', 'SUPER_ADMIN');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r join permissions p on p.code in ('qualifications.read.team', 'briefings.read.team')
where r.code in ('SUPERVISOR', 'SUPER_ADMIN');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r
join permissions p on p.code in ('qualifications.read.all', 'qualifications.manage', 'briefings.read.all',
                                 'briefings.manage')
where r.code in ('HR_MANAGER', 'ADMIN', 'SUPER_ADMIN');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r join permissions p on p.code in ('sitereports.write', 'sitereports.read')
where r.code in ('SUPERVISOR', 'ADMIN', 'SUPER_ADMIN');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r join permissions p on p.code = 'sitereports.manage'
where r.code in ('ADMIN', 'SUPER_ADMIN');
