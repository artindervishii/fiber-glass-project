-- Clock-in and clock-out reminders from each worker's own schedule.

-- Optional start and end per working day, as wall-clock times in the employee's time zone. An end before the start
-- means the shift ends the next day (it still belongs to its start day). Existing schedules get no times: reminders
-- start once an administrator sets them.
alter table work_schedule_days
    add column start_time time,
    add column end_time   time,
    add constraint ck_work_schedule_days_times_pair check ((start_time is null) = (end_time is null)),
    add constraint ck_work_schedule_days_times_differ check (start_time is null or start_time <> end_time);

-- Company policy: reminders on or off, and how long after the scheduled time the one follow-up comes.
alter table company_settings
    add column work_reminders_enabled          boolean not null default true,
    add column work_reminder_follow_up_minutes integer not null default 15,
    add constraint ck_company_settings_work_reminder_follow_up check (work_reminder_follow_up_minutes between 5 and 120);

-- The worker's own switch (Profile · Notifications).
alter table user_preferences
    add column notify_work_reminders boolean not null default true;

-- Each reminder handled for an employee's work day, claimed before its push is queued: a replay, a restart or a
-- second instance never sends the same reminder twice. pushed = a push was queued (a device, the preference on).
create table work_reminders (
    id          uuid primary key default uuidv7(),
    employee_id uuid        not null references employees (id) on delete cascade,
    work_date   date        not null,
    kind        varchar(30) not null,
    due_at      timestamptz not null,
    created_at  timestamptz not null,
    pushed      boolean     not null,
    constraint uq_work_reminders_employee_day_kind unique (employee_id, work_date, kind),
    constraint ck_work_reminders_kind check (kind in ('CLOCK_IN', 'CLOCK_IN_FOLLOW_UP', 'CLOCK_OUT',
        'CLOCK_OUT_FOLLOW_UP'))
);

create index ix_work_reminders_work_date on work_reminders (work_date);

-- Reminders ring on their own Android channel ("Work reminders"), which workers can control in system settings.
alter table push_outbox
    add column channel_id varchar(40);
