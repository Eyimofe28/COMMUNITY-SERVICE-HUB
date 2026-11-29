-- 008: Who cancelled an opportunity (approval undo + admin cancel)
--
-- Faculty cancel their own approved opportunities; admins can now cancel any
-- approved opportunity too (e.g. a problem found after approval). Students and
-- the faculty member are told who cancelled it, so the user is recorded.
-- Existing cancellations were all made by the faculty member who created them.

ALTER TABLE opportunity
    ADD COLUMN "Cancelled_By" integer REFERENCES users ("User_ID") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE opportunity SET "Cancelled_By" = "Faculty_ID" WHERE "Approval_Status" = 'Cancelled';
