-- Drafts and scheduled announcements. Only a SENT announcement has a publish time, recipients and notifications;
-- until then the audience is the chosen teams or employees, resolved when it goes out.
alter table announcements
    add column status        varchar(10),
    add column scheduled_for timestamptz,
    add column created_at    timestamptz,
    add column updated_at    timestamptz,
    add column version       bigint not null default 0,
    alter column published_at drop not null;
update announcements set status = 'SENT', created_at = published_at, updated_at = published_at;
alter table announcements
    alter column status set not null,
    alter column created_at set not null,
    alter column updated_at set not null,
    drop constraint ck_announcements_audience,
    add constraint ck_announcements_audience check (audience in ('ALL', 'TEAMS', 'EMPLOYEES')),
    add constraint ck_announcements_status check (status in ('DRAFT', 'SCHEDULED', 'SENT')),
    add constraint ck_announcements_sent check ((status = 'SENT') = (published_at is not null)),
    add constraint ck_announcements_scheduled check (status <> 'SCHEDULED' or scheduled_for is not null);

-- The sender picks up due announcements by this index.
create index ix_announcements_due on announcements (scheduled_for) where status = 'SCHEDULED';

-- Employees chosen one by one (audience EMPLOYEES).
create table announcement_employees (
    announcement_id uuid not null references announcements (id) on delete cascade,
    employee_id     uuid not null references employees (id) on delete cascade,
    primary key (announcement_id, employee_id)
);

create index ix_announcement_employees_employee on announcement_employees (employee_id);
