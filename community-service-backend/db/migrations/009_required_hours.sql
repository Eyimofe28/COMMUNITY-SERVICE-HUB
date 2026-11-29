-- 009: Admin-set service hours requirement, standard and transfer students
--
-- The required hours used to be fixed at 60 in the code. Admins now set two
-- numbers on the Admin Dashboard (stored in app_settings):
--   required_hours_standard  - first-year / continuing students (default 60)
--   required_hours_transfer  - transfer students (default 40)
-- A change applies to everyone of that type immediately (nothing is copied
-- onto students, so progress is always measured against the current number).
--
-- Transfer status is declared by the student at sign-up and confirmed by an
-- admin; until it is confirmed the standard requirement applies:
--   'none'      - not a transfer student
--   'pending'   - said "transfer" at sign-up, waiting for the office
--   'confirmed' - transfer requirement applies

ALTER TABLE student
    ADD COLUMN "Transfer_Status" varchar(10) NOT NULL DEFAULT 'none'
        CHECK ("Transfer_Status" IN ('none', 'pending', 'confirmed'));

CREATE INDEX student_transfer_status_idx ON student ("Transfer_Status");

INSERT INTO app_settings ("Key", "Value") VALUES
    ('required_hours_standard', '60'),
    ('required_hours_transfer', '40')
ON CONFLICT ("Key") DO NOTHING;
