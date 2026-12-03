-- Minimum crew per team ("Used for leave conflict warnings") and the company switch "Staffing warning: warn when a
-- team would fall below its minimum crew". Teams have no minimum until one is set, so nothing changes by default.
alter table teams
    add column min_crew int,
    add constraint ck_teams_min_crew check (min_crew is null or min_crew between 1 and 999);

alter table company_settings
    add column staffing_warning boolean not null default true;
