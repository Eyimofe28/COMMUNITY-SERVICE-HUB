// =============================================================================
// Authentication controller: registration (signup), login and change password
// -----------------------------------------------------------------------------
// Routes: see routes/authRoutes.js. Every handler follows the same pattern:
//   1. INPUT VALIDATION  - reject bad input with 400 before touching the database
//   2. DATABASE WORK     - parameterized queries ($1, $2 ...) only, never string
//                          concatenation, so user input cannot inject SQL
//   3. RESPONSE          - JSON { message, ... } with a meaningful HTTP status
//   4. ERROR HANDLING    - expected problems get specific 4xx messages; unexpected
//                          errors are logged on the server and the client gets a
//                          generic 500 message (no internal details leak out)
// =============================================================================

const jwt = require("jsonwebtoken");
const db = require("../config/db");
const { validatePassword, hashPassword, verifyPassword, needsRehash } = require("../utils/passwordPolicy");
const { normalizeEmail, validateName, validateEmail, validateDepartment } = require("../utils/validation");
const { effectiveRole, accountStatusNotice } = require("../utils/roles");
const { requiresApproval, getOfficeContact, getRequiredHours, requiredHoursFor, getSemesterBounds, getAtRiskLimit } = require("../utils/settings");
const { validateGradTerm, gradTerm, earliestTerm, semestersLeft, studentTermOptions, YEARS_AHEAD } = require("../utils/gradTerm");
const { todayOnCampus } = require("../utils/dates");
const { creditsFor } = require("../utils/serviceHours");

// Postgres error code for a UNIQUE constraint violation (e.g. duplicate email)
const UNIQUE_VIOLATION = "23505";

// How long a login token stays valid before the user must log in again
const TOKEN_LIFETIME = process.env.JWT_EXPIRES_IN || "1d";

// -----------------------------------------------------------------------------
// POST /api/auth/signup  -  register a new student or faculty account
// Body: { firstName, lastName, email, password, role, department? }
// NOTE: Email verification was removed (MVSU's mail filter blocks the codes).
// Accounts are created immediately. Admin approval of new accounts is planned.
// -----------------------------------------------------------------------------
exports.signup = async (req, res) => {
    const { email, password, role, firstName, lastName, department, transferStudent, gradSeason, gradYear } = req.body;

    let client;
    try {
        // ---- 1. Input validation ----
        if (!email || !password || !role || !firstName || !lastName) {
            return res.status(400).json({ message: "Missing required fields." });
        }

        const normalizedEmail = normalizeEmail(email);

        // Only students and faculty can self-register; admins are created by admins
        if (!["student", "faculty"].includes(role)) {
            return res.status(400).json({ message: "Invalid role." });
        }

        // Run each rule in turn; the first failure is returned to the user
        const inputError =
            validateName(firstName, "First name") ||
            validateName(lastName, "Last name") ||
            validateEmail(normalizedEmail) ||
            validatePassword(password) ||
            (role === "faculty" ? validateDepartment(department) : null);

        if (inputError) {
            return res.status(400).json({ message: inputError });
        }

        // Students may say they are transferring in (true/false, optional). It is
        // only a request: the standard requirement applies until an admin confirms.
        if (transferStudent !== undefined && typeof transferStudent !== "boolean") {
            return res.status(400).json({ message: "transferStudent must be true or false." });
        }
        const transferStatus = role === "student" && transferStudent === true ? "pending" : "none";

        // Students may give their expected graduation term (optional; G1)
        const hasGradTerm = role === "student" && gradSeason !== undefined && gradSeason !== null && gradSeason !== "";
        if (hasGradTerm) {
            const gradError = validateGradTerm(gradSeason, Number(gradYear), { bounds: await getSemesterBounds() });
            if (gradError) return res.status(400).json({ message: gradError });
        }

        // Friendly early check for an existing account (the UNIQUE constraint on
        // users."Email" is the real guarantee - see the catch block below)
        const { rows: existing } = await db.query(
            'SELECT "User_ID" FROM users WHERE "Email" = $1',
            [normalizedEmail]
        );
        if (existing.length > 0) {
            return res.status(409).json({ message: "Email already registered." });
        }

        // ---- 2. Security: store only a bcrypt hash of the password ----
        const hashedPassword = await hashPassword(password);

        // ---- 3. Database: Users row + subtype row in ONE transaction ----
        // Either both rows are saved or neither is, so there is never a user
        // without its student/faculty record.
        client = await db.connect();
        await client.query("BEGIN");

        // Account approval (P5a): if admins require approval for this role, the
        // account starts as "pending" and cannot log in until an admin approves it
        const pendingApproval = await requiresApproval(role, client);

        const { rows: inserted } = await client.query(
            `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role", "Account_Status")
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING "User_ID"`,
            [firstName, lastName, normalizedEmail, hashedPassword, role, pendingApproval ? "pending" : "approved"]
        );

        const userId = inserted[0].User_ID;

        if (role === "student") {
            await client.query(
                `INSERT INTO student ("User_ID", "Service_Hours_Total", "Transfer_Status", "Grad_Season", "Grad_Year")
                 VALUES ($1, 0, $2, $3, $4)`,
                [userId, transferStatus, hasGradTerm ? gradSeason : null, hasGradTerm ? Number(gradYear) : null]
            );
            // The first entry of the graduation-term history
            if (hasGradTerm) {
                await client.query(
                    `INSERT INTO grad_term_history ("Student_ID", "New_Season", "New_Year", "Changed_By") VALUES ($1, $2, $3, $1)`,
                    [userId, gradSeason, Number(gradYear)]
                );
            }
        }

        if (role === "faculty") {
            await client.query(
                'INSERT INTO faculty ("User_ID", "Faculty_Dept", "Approver") VALUES ($1, $2, false)',
                [userId, department]
            );
        }

        await client.query("COMMIT");

        // pendingApproval tells the frontend which message to show on the login page
        return res.status(201).json({
            message: pendingApproval
                ? "Account created. An administrator needs to approve it before you can log in."
                : "Account created. You can now log in.",
            pendingApproval,
        });

    } catch (error) {
        // ---- 4. Error handling ----
        // Undo any partial work; a failed rollback must not hide the real error
        if (client) await client.query("ROLLBACK").catch(() => {});

        // Two signups with the same email at the same moment: the database's
        // UNIQUE constraint rejects the second one - report it as a duplicate
        if (error.code === UNIQUE_VIOLATION) {
            return res.status(409).json({ message: "Email already registered." });
        }

        console.error("Signup Error:", error);
        return res.status(500).json({ message: "Server error during signup. Please try again." });
    } finally {
        // Always return the connection to the pool
        if (client) client.release();
    }
};

// -----------------------------------------------------------------------------
// POST /api/auth/login  -  check credentials and issue a login token
// Body: { email, password }
// Returns: { token, role, userId, firstName, profile }
// -----------------------------------------------------------------------------
exports.login = async (req, res) => {
  const { email, password } = req.body;

  try {
    // ---- 1. Input validation (type checks stop non-string input crashing the handler) ----
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    // ---- 2. Database: look the user up by normalized email ----
    const { rows } = await db.query(
      'SELECT "User_ID", "First_Name", "Email", "Password_Hash", "Role", "Account_Status", "Must_Change_Password" FROM users WHERE "Email" = $1',
      [normalizeEmail(email)]
    );
    const user = rows[0];

    // ---- 3. Security: check the password against the stored bcrypt hash ----
    // verifyPassword does the same amount of work even when the email does not
    // exist, and both failures return the SAME message, so an attacker cannot
    // tell which emails have accounts.
    const passwordOk = await verifyPassword(password, user?.Password_Hash);
    if (!user || !passwordOk) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    // Account approval (P5a): a pending or declined account gets an explanation
    // instead of a token. Only reached with the CORRECT password, so this never
    // reveals which emails have accounts.
    const notice = accountStatusNotice(user.Account_Status, user.Email, await getOfficeContact());
    if (notice) {
      return res.status(403).json(notice);
    }

    // Upgrade an older, weaker hash now that we know the correct password.
    // A failure here must not block the login, so it is only logged.
    if (needsRehash(user.Password_Hash)) {
      try {
        await db.query('UPDATE users SET "Password_Hash" = $1 WHERE "User_ID" = $2', [
          await hashPassword(password),
          user.User_ID,
        ]);
      } catch (rehashError) {
        console.error("Password rehash failed (login continues):", rehashError.message);
      }
    }

    // ---- 4. Load the role-specific profile ----
    let role = user.Role;
    let profile = {};

    if (role === "student") {
      const { rows: student } = await db.query(
        'SELECT "Service_Hours_Total" FROM student WHERE "User_ID" = $1',
        [user.User_ID]
      );
      profile = student[0] || {};
    }

    if (role === "faculty") {
      const { rows: faculty } = await db.query(
        'SELECT "Faculty_Dept", "Approver" FROM faculty WHERE "User_ID" = $1',
        [user.User_ID]
      );
      profile = faculty[0] || {};

      // Faculty with the Approver flag get the "approver" role for routing/permissions
      role = effectiveRole(role, profile.Approver);
    }

    // ---- 5. Issue a signed token (JWT) ----
    // Contains only the user ID and role - never the password or hash. Signed with
    // JWT_SECRET, so it cannot be forged or edited, and it expires automatically.
    const token = signToken(user.User_ID, role);

    return res.status(200).json({
      message: "Login successful.",
      token,
      role,
      userId: user.User_ID,
      firstName: user.First_Name,
      profile,
      // An admin reset this password: the app asks for a new one before anything else
      mustChangePassword: user.Must_Change_Password === true,
    });

  } catch (error) {
    // ---- 6. Error handling: unexpected failure (e.g. database unreachable) ----
    console.error("Login Error:", error);
    return res.status(500).json({ message: "Server error during login. Please try again." });
  }
};

// Signed login token (JWT) with only the user ID and role - never the password.
// Used at login and after a password change (which invalidates older tokens).
function signToken(userId, role) {
  return jwt.sign({ userId, role }, process.env.JWT_SECRET, { expiresIn: TOKEN_LIFETIME });
}

// -----------------------------------------------------------------------------
// GET /api/auth/grad-terms  -  the graduation terms a student may pick (public:
// the sign-up form needs them). They follow the admin-set semester months, so
// the page never has to guess (e.g. in Summer the earliest is the coming Fall).
// -----------------------------------------------------------------------------
exports.gradTermOptions = async (req, res) => {
  try {
    return res.status(200).json({ options: studentTermOptions(await getSemesterBounds()) });
  } catch (error) {
    console.error("Grad Term Options Error:", error);
    return res.status(500).json({ message: "Server error loading the graduation terms." });
  }
};

// -----------------------------------------------------------------------------
// GET /api/auth/me  -  who is logged in, with their CURRENT role and account
// details (name, email, department) for the Settings page
// Requires a valid token. The frontend calls this when a page loads so a role
// changed by an admin (e.g. promoted to approver) is picked up without logging
// in again. The role is the one authMiddleware read from the database.
// -----------------------------------------------------------------------------
// For students: { transferStatus, requiredHours, requirements: { standard, transfer }, graduation }
//   graduation (G1): { term, semestersLeft, semestersLeftWithSummer, passed,
//     earliest, latestYear, atRiskLimit } - term is null until the student sets it
//   credits (V1): verified hours credited by the office that still count
//     [{ id, hours, earnedOn, note, addedAt }] - shown on Service Progress
async function studentRequirement(user) {
  if (user.info.Role !== "student") return {};
  const { rows } = await db.query(
    'SELECT "Transfer_Status", "Grad_Season", "Grad_Year" FROM student WHERE "User_ID" = $1',
    [user.userId]
  );
  const transferStatus = rows[0]?.Transfer_Status || "none";
  const requirements = await getRequiredHours();
  const bounds = await getSemesterBounds();
  const term = gradTerm(rows[0]?.Grad_Season, rows[0]?.Grad_Year);
  const standard = semestersLeft(term, { bounds });
  const earliest = earliestTerm(bounds);
  return {
    transferStatus,
    requiredHours: requiredHoursFor(transferStatus, requirements),
    requirements,
    graduation: {
      term,
      semestersLeft: standard.left,
      semestersLeftWithSummer: semestersLeft(term, { bounds, includeSummer: true }).left,
      passed: standard.passed,
      earliest,
      latestYear: Number(todayOnCampus().slice(0, 4)) + YEARS_AHEAD,
      atRiskLimit: await getAtRiskLimit(),
    },
    credits: await creditsFor(db, user.userId),
  };
}

exports.me = async (req, res) => {
  try {
    // Faculty / approvers: include their department (shown on the Settings page)
    let department = null;
    if (req.user.info.Role === "faculty") {
      const { rows } = await db.query('SELECT "Faculty_Dept" FROM faculty WHERE "User_ID" = $1', [req.user.userId]);
      department = rows[0]?.Faculty_Dept || null;
    }

    return res.status(200).json({
      userId: req.user.userId,
      role: req.user.role,
      firstName: req.user.info.First_Name,
      lastName: req.user.info.Last_Name,
      email: req.user.info.Email,
      department,
      mustChangePassword: req.user.mustChangePassword,
      // Settings page: "Member since" and who to contact to change details
      memberSince: req.user.info.Created_At,
      officeContact: await getOfficeContact(),
      // Students: transfer status and the hours THEY need (Service Progress)
      ...(await studentRequirement(req.user)),
    });
  } catch (error) {
    console.error("Me Error:", error);
    return res.status(500).json({ message: "Server error loading your account." });
  }
};

// -----------------------------------------------------------------------------
// POST /api/auth/change-password  -  change the logged-in user's password
// Requires a valid token (auth middleware). Body: { currentPassword, newPassword }
// -----------------------------------------------------------------------------
exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  try {
    // ---- 1. Input validation ----
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword || !newPassword) {
      return res.status(400).json({ message: "Current and new password are required." });
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    if (newPassword === currentPassword) {
      return res.status(400).json({ message: "New password must be different from the current password." });
    }

    // ---- 2. Security: a stolen/unattended session alone cannot change the
    // password - the current password must be re-entered and verified ----
    const { rows } = await db.query(
      'SELECT "Password_Hash" FROM users WHERE "User_ID" = $1',
      [req.user.userId]
    );
    if (!(await verifyPassword(currentPassword, rows[0]?.Password_Hash))) {
      return res.status(400).json({ message: "Current password is incorrect." });
    }

    // ---- 3. Database: store the new hash and the change time ----
    // (and clear the "temporary password" flag an admin reset may have set)
    // The change time (rounded down to the second, from this server's clock -
    // the same clock that sets a token's issue time) makes authMiddleware reject
    // every token issued before it, signing out all other browsers.
    const changedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    await db.query(
      'UPDATE users SET "Password_Hash" = $1, "Password_Changed_At" = $2, "Must_Change_Password" = FALSE WHERE "User_ID" = $3',
      [await hashPassword(newPassword), changedAt, req.user.userId]
    );

    // ---- 4. A fresh token keeps THIS browser logged in ----
    return res.status(200).json({
      message: "Password changed. You have been signed out on all other devices.",
      token: signToken(req.user.userId, req.user.role),
    });

  } catch (error) {
    console.error("Change Password Error:", error);
    return res.status(500).json({ message: "Server error while changing password. Please try again." });
  }
};
