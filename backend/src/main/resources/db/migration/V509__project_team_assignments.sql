-- A team assigned to a project (optionally one job site of it) for a date range. Every member gets an employee
-- assignment linked to it: members who join the team later get one, leavers' assignments end, and removing the
-- team assignment removes the assignments it created.
create table project_team_assignments (
    id          uuid primary key default uuidv7(),
    project_id  uuid        not null references projects (id),
    team_id     uuid        not null references teams (id) on delete cascade,
    job_site_id uuid,
    valid_from  date        not null,
    valid_to    date,
    created_at  timestamptz not null,
    updated_at  timestamptz not null,
    version     bigint      not null default 0,
    constraint fk_project_team_assignments_job_site foreign key (job_site_id, project_id)
        references job_sites (id, project_id),
    constraint ck_project_team_assignments_dates check (valid_to is null or valid_to >= valid_from)
);

create index ix_project_team_assignments_project on project_team_assignments (project_id, valid_from);
create index ix_project_team_assignments_team on project_team_assignments (team_id, valid_from, valid_to);
create index ix_project_team_assignments_job_site on project_team_assignments (job_site_id);

alter table employee_assignments
    add column team_assignment_id uuid references project_team_assignments (id) on delete cascade;

create index ix_employee_assignments_team_assignment on employee_assignments (team_assignment_id, employee_id);
