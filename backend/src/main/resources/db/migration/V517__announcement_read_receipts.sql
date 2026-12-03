-- Read confirmation and reminders for announcements: the dashboard's "Delivery and read status".
alter table announcements
    add column confirmation_requested boolean not null default false,
    add column last_reminded_at       timestamptz;

-- Recipients who confirmed that they have read an announcement that asked for it; the first confirmation stays.
create table announcement_confirmations (
    announcement_id uuid        not null,
    employee_id     uuid        not null,
    confirmed_at    timestamptz not null,
    primary key (announcement_id, employee_id),
    foreign key (announcement_id, employee_id)
        references announcement_recipients (announcement_id, employee_id) on delete cascade
);

create index ix_announcement_confirmations_employee on announcement_confirmations (employee_id);
