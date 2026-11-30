// =============================================================================
// Authentication middleware - protects every route that needs a logged-in user
// -----------------------------------------------------------------------------
// Usage: router.get(path, auth, handler)
//
// CLIENT/SERVER COMMUNICATION: the frontend sends the login token on each request
//   in the header "Authorization: Bearer <token>" (added automatically by
//   community-service-frontend/src/api/axios.js).
// SECURITY: the token's signature and expiry are verified with JWT_SECRET, and the
//   user must still exist (a deleted account's token stops working immediately).
//   The role is read fresh from the database on every request, so role changes
//   apply immediately. Only non-sensitive user fields are loaded - never the
//   password hash.
// TEMPORARY PASSWORDS: after an admin resets a password, the account may only
//   choose a new password (and ask who it is) until it does: every other route
//   answers 403 with code PASSWORD_CHANGE_REQUIRED. Those two routes use
//   auth.allowingPasswordChange instead of auth.
// ERROR HANDLING: any problem -> 401, which tells the frontend to log in again.
// =============================================================================

const jwt = require("jsonwebtoken");
const db = require("../config/db");
const { effectiveRole, USER_WITH_ROLE_SQL } = require("../utils/roles");

const authenticate = (allowPasswordChange) => async (req, res, next) => {
    try {
        // 1. Read the token from the Authorization header
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ message: "Please log in to continue." });
        }

        const token = authHeader.split(" ")[1];

        // 2. Verify signature + expiry. Only HS256 is accepted, so a token signed
        //    with a different (or no) algorithm is rejected.
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });

        // 3. Load the account and its CURRENT role from the database
        //    (parameterized query). A deleted account is rejected.
        const { rows } = await db.query(USER_WITH_ROLE_SQL, [decoded.userId]);

        if (rows.length === 0) {
            return res.status(401).json({ message: "Your account no longer exists. Please log in again." });
        }

        // 4. An account that is not approved (pending or declined) cannot use the
        //    API, even with a token. The login page explains the reason.
        if (rows[0].Account_Status !== "approved") {
            return res.status(401).json({ message: "Your account is not active. Log in again for details." });
        }

        // 5. A token issued before the last password change is no longer valid,
        //    so changing a password signs out every other browser. (iat = the
        //    token's issue time in whole seconds; the change time is stored
        //    rounded down to the second by the same server clock.)
        const changedAt = rows[0].Password_Changed_At;
        if (changedAt && decoded.iat < Math.floor(new Date(changedAt).getTime() / 1000)) {
            return res.status(401).json({ message: "Your password was changed. Please log in again." });
        }

        // 6. A temporary password (set by an admin) must be replaced first
        if (rows[0].Must_Change_Password && !allowPasswordChange) {
            return res.status(403).json({
                code: "PASSWORD_CHANGE_REQUIRED",
                message: "Choose a new password to continue.",
            });
        }

        // 7. Attach the user to the request for the route handlers.
        //    The role comes from the database, NOT from the token, so an admin
        //    promoting/demoting an approver takes effect on the very next request.
        const { Approver, Password_Changed_At, Must_Change_Password, ...info } = rows[0];
        req.user = {
            userId: decoded.userId,
            role: effectiveRole(info.Role, Approver),
            mustChangePassword: Must_Change_Password === true,
            info
        };

        next();

    } catch (error) {
        // Expired or tampered tokens are expected - log one line, not a stack trace
        if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") {
            return res.status(401).json({ message: "Your session has expired. Please log in again." });
        }

        // Anything else (e.g. database unreachable) is a server problem, not the user's
        console.error("Auth Middleware Error:", error);
        return res.status(500).json({ message: "Server error while checking your login. Please try again." });
    }
};

// Every protected route
module.exports = authenticate(false);
// Change password and "who am I": also reachable with a temporary password
module.exports.allowingPasswordChange = authenticate(true);
