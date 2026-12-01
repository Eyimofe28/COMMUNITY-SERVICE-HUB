// =============================================================================
// Authentication routes - mounted at /api/auth in server.js
// -----------------------------------------------------------------------------
//   POST /api/auth/signup           create a student or faculty account
//   POST /api/auth/login            check credentials, return a login token (JWT)
//   POST /api/auth/change-password  change own password (must be logged in)
//   GET  /api/auth/me               current user + current role (must be logged in)
//   PUT  /api/auth/grad-term        a student sets their expected graduation term (G1)
//   GET  /api/auth/grad-terms       the terms a student may pick (public; sign-up form)
//
// SECURITY: signup/login are rate limited against brute force; change-password
//   requires a valid token (auth middleware) AND the current password.
//   change-password and me stay open to an account with a temporary password
//   (set by an admin) so it can choose its own; everything else is closed to it.
// =============================================================================

const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const { loginLimiter, signupLimiter, passwordChangeLimiter } = require('../middleware/rateLimiters');
const { signup, login, changePassword, me, gradTermOptions } = require('../controllers/authController');
const { updateMyGradTerm } = require('../controllers/gradTermController');
const { isStudent } = require('../middleware/roleMiddleware');

router.post('/signup', signupLimiter, signup);
router.post('/login', loginLimiter, login);
router.post('/change-password', auth.allowingPasswordChange, passwordChangeLimiter, changePassword);
router.get('/me', auth.allowingPasswordChange, me);
router.put('/grad-term', auth, isStudent, updateMyGradTerm);
router.get('/grad-terms', gradTermOptions);

module.exports = router;
