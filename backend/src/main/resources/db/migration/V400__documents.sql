-- Uploaded documents (medical certificates and other leave attachments).
-- The content lives on disk under DOCUMENT_STORAGE_PATH, outside any web root, under a random storage key.
-- The original file name is metadata only and is never used to build a path.

create table documents (
    id                  uuid primary key default uuidv7(),
    owner_employee_id   uuid         not null references employees (id),
    category            varchar(30)  not null,
    file_name           varchar(255) not null,
    content_type        varchar(100) not null,
    size_bytes          bigint       not null,
    sha256              varchar(64)  not null,
    storage_key         varchar(100) not null,
    uploaded_at         timestamptz  not null,
    uploaded_by_user_id uuid         not null references users (id),
    constraint uq_documents_storage_key unique (storage_key),
    constraint ck_documents_category check (category in ('MEDICAL_CERTIFICATE', 'OTHER')),
    constraint ck_documents_content_type check (
        content_type in ('image/jpeg', 'image/png', 'image/heic', 'application/pdf')),
    constraint ck_documents_size check (size_bytes > 0),
    constraint ck_documents_sha256 check (sha256 ~ '^[0-9a-f]{64}$'),
    constraint ck_documents_storage_key check (storage_key ~ '^[0-9a-f]{2}/[0-9a-f-]{36}$')
);

create index ix_documents_owner on documents (owner_employee_id, uploaded_at);
create index ix_documents_uploaded_by on documents (uploaded_by_user_id);
