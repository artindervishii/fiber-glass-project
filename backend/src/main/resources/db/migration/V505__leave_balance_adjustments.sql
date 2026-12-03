-- HR adjustments of a year's annual leave (e.g. compensation days), each with a reason. They add to (or take from)
-- the year's total; the entitlement itself stays as configured.
create table leave_balance_adjustments (
    id                 uuid primary key default uuidv7(),
    employee_id        uuid         not null references employees (id) on delete cascade,
    year               integer      not null,
    days               integer      not null,
    reason             varchar(500) not null,
    created_at         timestamptz  not null,
    created_by_user_id uuid references users (id) on delete set null,
    constraint ck_leave_balance_adjustments_year check (year between 2000 and 2100),
    constraint ck_leave_balance_adjustments_days check (days <> 0 and days between -366 and 366)
);

create index ix_leave_balance_adjustments_employee on leave_balance_adjustments (employee_id, year, created_at);
create index ix_leave_balance_adjustments_created_by on leave_balance_adjustments (created_by_user_id);
