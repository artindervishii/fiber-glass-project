-- Policies decided after the design export (see CLAUDE.md "Design decisions").
alter table company_settings
    add column location_required_to_start        boolean not null default true,
    add column auto_stop_unconfirmed_at_midnight boolean not null default true,
    add column sick_certificate_due_working_days integer not null default 1,
    add constraint ck_company_settings_certificate_due check (sick_certificate_due_working_days between 0 and 30);
