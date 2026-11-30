-- Read counts in the announcement history look up the notifications of an announcement by target.
create index ix_notifications_announcement on notifications (target_id) where target_screen = 'ANNOUNCEMENT';
