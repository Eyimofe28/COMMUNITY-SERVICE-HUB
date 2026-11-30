// =============================================================================
// Screenshot sweep (DEVELOPMENT ONLY) - every page at several screen widths
// -----------------------------------------------------------------------------
// From the project root, with the backend and the frontend dev server running:
//   npm run screenshots                          all pages at 320, 390, 820, 1024, 1440px
//   npm run screenshots -- --widths 390,1440     chosen widths
//   npm run screenshots -- --only admin          pages whose name contains "admin"
//   npm run screenshots -- --out before          save into out/before (default out/latest)
// Then compare two runs pixel by pixel:
//   npm run screenshots:compare -- before latest
//
// For each page and width it saves a full-page PNG to tools/screenshots/out/
// and reports two layout problems:
//   OVERFLOW - the page is wider than the screen (sideways scrolling)
//   CLIPPED  - something is cut off by a box that hides overflow (e.g. a
//              button running past the edge of a card)
// The run exits with code 1 if any are found, so it can be used as a check.
//
// SIGNING IN: no passwords are used. The tool picks existing accounts in the
// DEVELOPMENT database (a student and faculty member with the most data, an
// approver and an admin) and signs a 30-minute login token for each with the
// backend's JWT_SECRET, exactly as a login would. It refuses to run unless
// community-service-backend/.env has DB_ENVIRONMENT=development, so it can
// never touch the live database.
//
// Setup (once): see tools/screenshots/README.md
// =============================================================================

const path = require("path");
const fs = require("fs");

const ROOT = path.join(__dirname, "..", "..");
require("dotenv").config({ path: path.join(ROOT, "community-service-backend", ".env"), quiet: true });
if (process.env.DB_ENVIRONMENT !== "development") {
  console.error("Refusing to run: set DB_ENVIRONMENT=development in community-service-backend/.env (development database only).");
  process.exit(1);
}

const jwt = require("jsonwebtoken");
const { chromium } = require("playwright");
const db = require(path.join(ROOT, "community-service-backend", "config", "db"));
const PAGES = require("./pages");

// ---------- options ----------
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const WIDTHS = arg("widths", "320,390,820,1024,1440").split(",").map(Number);
const ONLY = arg("only", "");
const OUT = path.join(__dirname, "out", arg("out", "latest"));
const BASE = arg("base", process.env.SCREENSHOTS_BASE_URL || "http://localhost:3000");
const PHONE_LAYOUT_BELOW = 900; // AppLayout / AdminLayout switch here

// ---------- accounts (development database) ----------
async function pickAccounts() {
  const ok = `u."Account_Status" = 'approved' AND NOT u."Must_Change_Password"`;
  const one = async (who, sql) => {
    const { rows } = await db.query(sql);
    if (!rows[0]) throw new Error(`No ${who} account in the development database (try npm run db:demo-stats).`);
    return rows[0];
  };
  const accounts = {
    student: await one("student", `SELECT u."User_ID", u."First_Name" FROM users u JOIN registration r ON r."Student_ID" = u."User_ID"
      WHERE u."Role" = 'student' AND ${ok} GROUP BY u."User_ID" ORDER BY COUNT(*) DESC, u."User_ID" LIMIT 1`),
    faculty: await one("faculty", `SELECT u."User_ID", u."First_Name" FROM users u JOIN faculty f ON f."User_ID" = u."User_ID"
      JOIN opportunity o ON o."Faculty_ID" = u."User_ID" WHERE NOT f."Approver" AND ${ok}
      GROUP BY u."User_ID" ORDER BY COUNT(*) DESC, u."User_ID" LIMIT 1`),
    approver: await one("approver", `SELECT u."User_ID", u."First_Name" FROM users u JOIN faculty f ON f."User_ID" = u."User_ID"
      WHERE f."Approver" AND ${ok} ORDER BY u."User_ID" LIMIT 1`),
    admin: await one("admin", `SELECT u."User_ID", u."First_Name" FROM users u WHERE u."Role" = 'admin' AND ${ok} ORDER BY u."User_ID" LIMIT 1`),
  };
  // A session like the one the login page saves
  for (const [role, u] of Object.entries(accounts)) {
    accounts[role] = {
      role,
      userId: u.User_ID,
      firstName: u.First_Name,
      token: jwt.sign({ userId: u.User_ID, role }, process.env.JWT_SECRET, { expiresIn: "30m" }),
    };
  }
  return accounts;
}

// ---------- layout checks (run inside the page) ----------
function findProblems() {
  const W = window.innerWidth;
  const clipped = [];
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= W + 1 || r.left >= W) continue;
    if (el.closest("[aria-hidden=true]") || getComputedStyle(el).visibility === "hidden") continue;
    // Walk up: a sideways-scrolling area is fine; a box that hides overflow
    // and ends inside the screen means this element is cut off
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (/(auto|scroll)/.test(s.overflowX)) break;
      if (/(hidden|clip)/.test(s.overflowX) && a.getBoundingClientRect().right <= W + 1) {
        clipped.push(`${el.tagName.toLowerCase()} "${(el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 30)}"`);
        break;
      }
    }
  }
  return { pageWidth: document.documentElement.scrollWidth, width: W, clipped };
}

async function signIn(page, session) {
  await page.goto(BASE + "/login");
  await page.evaluate((s) => {
    localStorage.clear();
    if (!s) return;
    for (const key of ["token", "role", "userId", "firstName"]) localStorage.setItem(key, String(s[key]));
  }, session);
}

async function capture(page, file, label) {
  const p = await page.evaluate(findProblems);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
  const issues = [];
  if (p.pageWidth > p.width) issues.push(`OVERFLOW ${p.pageWidth}px wide`);
  if (p.clipped.length) issues.push(`CLIPPED x${p.clipped.length}: ${p.clipped.slice(0, 3).join(", ")}`);
  console.log(`${label.padEnd(36)} ${issues.length ? "<-- " + issues.join("  ") : "ok"}`);
  return issues.length;
}

// ---------- run ----------
(async () => {
  try {
    await fetch(BASE);
  } catch {
    throw new Error(`The frontend is not running at ${BASE} (start it with npm start in community-service-frontend).`);
  }
  const accounts = await pickAccounts();
  await db.end();

  const pages = PAGES.filter(([name]) => name.includes(ONLY));
  const browser = await chromium.launch();
  let problems = 0;

  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: width < PHONE_LAYOUT_BELOW ? 844 : 900 } });
    const page = await context.newPage();
    for (const [name, who, address, tap] of pages) {
      await signIn(page, who ? accounts[who] : null);
      await page.goto(BASE + address);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1500); // entrance animations
      problems += await capture(page, path.join(OUT, String(width), `${name}.png`), `${width}px ${name}`);

      // Phones and portrait tablets: open the first item on list-then-detail pages
      if (tap && width < PHONE_LAYOUT_BELOW) {
        const item = page.locator(tap).first();
        if (await item.count()) {
          await item.click();
          await page.waitForTimeout(1200);
          problems += await capture(page, path.join(OUT, String(width), `${name}-detail.png`), `${width}px ${name}-detail`);
        }
      }
    }
    await context.close();
  }
  await browser.close();

  console.log(`\nSaved to ${path.relative(ROOT, OUT)}${problems ? `\n${problems} page(s) with layout problems.` : "\nNo layout problems found."}`);
  process.exit(problems ? 1 : 0);
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
