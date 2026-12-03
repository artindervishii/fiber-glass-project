-- Phase 2: who must use two-step sign-in (authenticator app) on the dashboard. Approved 2026-12-03:
-- required for accounts with admin or HR permissions by default, configurable.
alter table company_settings
    add column mfa_requirement varchar(30) not null default 'PRIVILEGED',
    add constraint ck_company_settings_mfa_requirement
        check (mfa_requirement in ('OFF', 'PRIVILEGED', 'ALL_DASHBOARD_USERS'));
