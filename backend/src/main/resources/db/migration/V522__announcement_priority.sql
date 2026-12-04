-- Announcement priority: NORMAL is only listed in the app, IMPORTANT is pushed and pinned for a while, URGENT is
-- pushed with sound. Announcements sent before keep IMPORTANT, which is how they were delivered.
alter table announcements
    add column priority varchar(10) not null default 'IMPORTANT',
    add constraint ck_announcements_priority check (priority in ('NORMAL', 'IMPORTANT', 'URGENT'));
alter table announcements alter column priority drop default;

-- An announcement's notification carries its priority, and an IMPORTANT one the end of its pinned time.
alter table notifications
    add column priority     varchar(10),
    add column pinned_until timestamptz,
    add constraint ck_notifications_priority check (priority in ('NORMAL', 'IMPORTANT', 'URGENT')),
    add constraint ck_notifications_pinned check (pinned_until is null or priority = 'IMPORTANT');
update notifications set priority = 'IMPORTANT' where target_screen = 'ANNOUNCEMENT';

-- Pushes that play no sound (IMPORTANT announcements); every other push keeps the default sound.
alter table push_outbox add column silent boolean not null default false;
