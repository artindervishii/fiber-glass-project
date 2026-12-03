-- Emailed set-password links: password reset ("forgot password") and employee invitations.
-- Only a SHA-256 hash of the token is stored; the token itself exists only in the email.
create table password_tokens (
    id                 uuid primary key default uuidv7(),
    user_id            uuid         not null references users (id) on delete cascade,
    purpose            varchar(20)  not null,
    token_hash         varchar(64)  not null,
    sent_to            varchar(320) not null,
    language           varchar(5)   not null,
    created_at         timestamptz  not null,
    expires_at         timestamptz  not null,
    used_at            timestamptz,
    revoked_at         timestamptz,
    delivery_status    varchar(20)  not null default 'PENDING',
    delivery_updated_at timestamptz,
    created_by_user_id uuid references users (id) on delete set null,
    version            bigint       not null default 0,
    constraint uq_password_tokens_hash unique (token_hash),
    constraint ck_password_tokens_purpose check (purpose in ('PASSWORD_RESET', 'INVITATION')),
    constraint ck_password_tokens_delivery check (delivery_status in ('PENDING', 'SENT', 'FAILED', 'NOT_SENT')),
    constraint ck_password_tokens_expiry check (expires_at > created_at),
    constraint ck_password_tokens_final check (used_at is null or revoked_at is null)
);

create index ix_password_tokens_user on password_tokens (user_id, purpose, created_at);
create index ix_password_tokens_created_by on password_tokens (created_by_user_id);
create index ix_password_tokens_expires on password_tokens (expires_at);
