-- 006: Sign out other sessions when a password changes (Settings batch)
--
-- Login tokens are valid for a day and are not stored anywhere, so changing a
-- password used to leave every other logged-in browser signed in. The time of
-- the last password change is now kept on the user; authMiddleware rejects any
-- token issued before it. The browser that made the change gets a fresh token.
--
-- NULL = password never changed since this migration, so existing tokens keep
-- working and nobody is logged out by the deploy.

ALTER TABLE users
    ADD COLUMN "Password_Changed_At" timestamptz NULL;
