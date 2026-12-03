-- Two-step sign-in (TOTP, RFC 6238) for dashboard sign-ins.

-- The authenticator secret of an account, encrypted (AES-GCM) because codes must be computed from it.
-- pending_* holds a secret that was shown for setup but not confirmed yet.
create table user_mfa (
    user_id            uuid primary key references users (id) on delete cascade,
    secret_ciphertext  varchar(255),
    enabled_at         timestamptz,
    pending_ciphertext varchar(255),
    pending_created_at timestamptz,
    -- The last 30-second step a code was accepted for: a code works once.
    last_used_step     bigint,
    created_at         timestamptz not null,
    updated_at         timestamptz not null,
    version            bigint      not null default 0,
    constraint ck_user_mfa_enabled check ((secret_ciphertext is null) = (enabled_at is null)),
    constraint ck_user_mfa_pending check ((pending_ciphertext is null) = (pending_created_at is null))
);

-- One-time recovery codes, stored as SHA-256 hashes.
create table mfa_recovery_codes (
    id         uuid primary key default uuidv7(),
    user_id    uuid        not null references users (id) on delete cascade,
    code_hash  varchar(64) not null,
    created_at timestamptz not null,
    used_at    timestamptz,
    constraint uq_mfa_recovery_codes_user_hash unique (user_id, code_hash)
);

create index ix_mfa_recovery_codes_user on mfa_recovery_codes (user_id);

-- A correct password on a dashboard sign-in opens a short-lived challenge for the second step.
create table mfa_challenges (
    id              uuid primary key default uuidv7(),
    token_hash      varchar(64)  not null,
    user_id         uuid         not null references users (id) on delete cascade,
    device_id       varchar(100) not null,
    device_name     varchar(200),
    client_type     varchar(10)  not null,
    created_at      timestamptz  not null,
    expires_at      timestamptz  not null,
    failed_attempts integer      not null default 0,
    completed_at    timestamptz,
    constraint uq_mfa_challenges_token unique (token_hash),
    constraint ck_mfa_challenges_client_type check (client_type in ('MOBILE', 'WEB')),
    constraint ck_mfa_challenges_attempts check (failed_attempts >= 0),
    constraint ck_mfa_challenges_expiry check (expires_at > created_at)
);

create index ix_mfa_challenges_user on mfa_challenges (user_id);
create index ix_mfa_challenges_expires on mfa_challenges (expires_at);

-- An admin reset of two-step sign-in ends the account's dashboard sessions.
alter table refresh_tokens drop constraint ck_refresh_tokens_reason;
alter table refresh_tokens add constraint ck_refresh_tokens_reason check (revoked_reason in
    ('ROTATED', 'LOGOUT', 'REUSE_DETECTED', 'PASSWORD_CHANGED', 'PASSWORD_RESET', 'ACCOUNT_DISABLED', 'MFA_RESET'));
