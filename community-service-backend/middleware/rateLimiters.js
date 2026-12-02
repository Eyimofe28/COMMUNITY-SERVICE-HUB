// =============================================================================
// Rate limiting: login, sign-up, the whole API, and actions that write data
// -----------------------------------------------------------------------------
// SECURITY: without a limit, anyone could try thousands of passwords against an
//   account (brute force) or script mass account creation. After too many
//   requests the endpoint answers 429 "Too many attempts" for a while.
// ERROR HANDLING: the limit response is JSON with a readable message, the same
//   shape as every other API error, so the frontend can display it.
// REUSABILITY: limiters are plain Express middleware, added to any route with
//   router.post(path, loginLimiter, handler).
//
// Counts are kept in memory, so they reset when the backend restarts.
//
// Limits (per 15 minutes / hour):
//   apiLimiter            300 requests per IP per 5 minutes, whole API (a page
//                         makes a few; this only stops floods and scripts)
//   loginLimiter          10 per email + IP per 15 minutes
//   signupLimiter         20 per IP per hour
//   writeLimiter(...)     per LOGGED-IN USER (not IP, so a shared campus network
//                         is fine), for actions that create or change data:
//                         opportunities 20/h, announcements 30/h,
//                         register / unregister 60/h, change password 10 per
//                         15 min (guessing the current password), admin
//                         password resets 20/h
// RATE_LIMIT_MULTIPLIER (optional, .env) scales every limit except login and
// sign-up; the test suite uses 100 so its many fast requests are not blocked.
// Behind a proxy (Apache, X1) set TRUST_PROXY so req.ip is the visitor's IP.
// =============================================================================

const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const tooManyAttempts = (message) => (req, res) => res.status(429).json({ message });
const MULTIPLIER = Math.max(1, Number(process.env.RATE_LIMIT_MULTIPLIER) || 1);

// Login: 10 attempts per 15 minutes for each email + IP address.
// Keyed on the email too, so students sharing one campus IP address do not lock
// each other out, while repeated guesses against one account are still blocked.
exports.loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        return `${ipKeyGenerator(req.ip)}|${email}`;
    },
    handler: tooManyAttempts("Too many login attempts. Please wait 15 minutes and try again."),
});

// Signup: 20 new-account attempts per hour from one IP address.
exports.signupLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: tooManyAttempts("Too many sign-up attempts from this network. Please try again later."),
});

// Whole API: 300 requests per IP per 5 minutes
exports.apiLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 300 * MULTIPLIER,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: tooManyAttempts("Too many requests from this network. Please wait a few minutes and try again."),
});

// Per logged-in user (runs after auth): limit "per window" with a readable message
const writeLimiter = (limit, windowMinutes, what) => rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: limit * MULTIPLIER,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => `user:${req.user?.userId ?? ipKeyGenerator(req.ip)}`,
    handler: tooManyAttempts(`Too many ${what}. Please wait a while and try again.`),
});

exports.opportunityWriteLimiter = writeLimiter(20, 60, "opportunity changes in an hour");
exports.announcementLimiter = writeLimiter(30, 60, "announcements in an hour");
exports.registrationLimiter = writeLimiter(60, 60, "registration changes in an hour");
exports.passwordChangeLimiter = writeLimiter(10, 15, "password change attempts");
exports.passwordResetLimiter = writeLimiter(20, 60, "password resets in an hour");
// Generous: when the office starts using the portal it may enter many students' past hours
exports.hourCreditLimiter = writeLimiter(200, 60, "credited-hours changes in an hour");
