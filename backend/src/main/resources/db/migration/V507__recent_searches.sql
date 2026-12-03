-- The dashboard's "Recent searches": search texts a user ran and results they opened. Personal UI state, kept
-- per user (the newest 20; the list shows the newest 10 the user may still see).
create table recent_searches (
    id          uuid primary key default uuidv7(),
    user_id     uuid        not null references users (id) on delete cascade,
    kind        varchar(10) not null,
    query       varchar(100),
    result_type varchar(20),
    result_id   uuid,
    used_at     timestamptz not null,
    constraint ck_recent_searches_kind check (kind in ('QUERY', 'RESULT')),
    constraint ck_recent_searches_shape check (
        (kind = 'QUERY' and query is not null and result_type is null and result_id is null)
        or (kind = 'RESULT' and query is null and result_type is not null and result_id is not null)),
    constraint ck_recent_searches_result_type check (result_type in ('EMPLOYEE', 'TEAM', 'PROJECT', 'JOB_SITE',
        'LEAVE_REQUEST', 'TIME_CORRECTION'))
);

-- Repeating a search or opening the same result again moves the existing entry to the top.
create unique index ux_recent_searches_query on recent_searches (user_id, lower(query)) where kind = 'QUERY';
create unique index ux_recent_searches_result on recent_searches (user_id, result_type, result_id)
    where kind = 'RESULT';
create index ix_recent_searches_user_used on recent_searches (user_id, used_at desc);
