-- When an employee was deactivated, so lists for a period (week reviews, summaries) leave out employees who were
-- no longer active in it. Set while inactive, cleared when the employee is activated again.
alter table employees add column deactivated_at timestamptz;

-- Existing inactive employees: their last deactivation in the audit log, otherwise their last change.
update employees e
set deactivated_at = coalesce(
        (select max(a.occurred_at) from audit_events a
         where a.entity_type = 'EMPLOYEE' and a.entity_id = e.id and a.action = 'EMPLOYEE_DEACTIVATED'),
        e.updated_at)
where not e.active;

alter table employees
    add constraint ck_employees_deactivated_at check (active = (deactivated_at is null));
