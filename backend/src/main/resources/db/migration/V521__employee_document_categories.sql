-- HR keeps an employee's file in the dashboard: contracts, safety instructions and qualifications next to the
-- certificates and other uploads from the app.
alter table documents
    drop constraint ck_documents_category,
    add constraint ck_documents_category check (category in
        ('MEDICAL_CERTIFICATE', 'CONTRACT', 'SAFETY', 'QUALIFICATION', 'OTHER'));
