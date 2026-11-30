-- 012: Admin password reset (A1)
--
-- An admin can reset a student's or faculty member's password to a random
-- temporary one. Until that person chooses their own password, every API call
-- except "change password" and "who am I" is refused (authMiddleware), so the
-- admin never knows the password the account ends up using.
--
-- FALSE for every existing account, so nobody is affected by the deploy.

ALTER TABLE users
    ADD COLUMN "Must_Change_Password" boolean NOT NULL DEFAULT FALSE;
