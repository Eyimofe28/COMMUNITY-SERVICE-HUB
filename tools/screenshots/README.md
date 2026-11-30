# Screenshot sweep (development only)

Takes a full-page screenshot of every page at several screen widths, and flags
layout problems: a page wider than the screen (**OVERFLOW**) or content cut off
by its box (**CLIPPED**). It was built for the responsiveness work (R1-R3) and
is meant to be re-run after any layout change.

It is **not part of the app**: nothing here is installed or deployed with the
backend or frontend, and it only runs against the **development** database.

## Setup (once)

```bash
cd tools/screenshots
npm install
npx playwright install chromium
```

## Use

Start the backend (`npm start` at the project root) and the frontend dev
server (`npm start` in `community-service-frontend`), then from the project root:

| Command | What it does |
|---|---|
| `npm run screenshots` | All pages at 320, 390, 820, 1024 and 1440px into `tools/screenshots/out/latest` |
| `npm run screenshots -- --widths 390,1440` | Only these widths |
| `npm run screenshots -- --only admin` | Only pages whose name contains "admin" (see `pages.js`) |
| `npm run screenshots -- --out before` | Save into `out/before` instead |
| `npm run screenshots:compare -- before latest` | Pixel-compare two runs; pictures of the differences go to `out/diff-before-latest` |

The run prints one line per page and width, and exits with code 1 if any
layout problem was found. On phone and tablet widths it also opens the first
item on the list-then-detail pages (Announcements, Attendance) and saves a
`-detail` screenshot.

A typical check for a layout change:

```bash
npm run screenshots -- --out before     # on the old code
# ...make the change...
npm run screenshots                     # on the new code
npm run screenshots:compare -- before latest
```

Small differences that are not real changes: the sign-in pages place their
background circles at random, and Settings and the splash screen are animated.

## How it signs in

No passwords. It picks existing accounts in the development database (the
student and faculty member with the most data, an approver and an admin) and
signs a 30-minute login token for each with the backend's `JWT_SECRET`, the
same way the login endpoint does. It refuses to run unless
`community-service-backend/.env` has `DB_ENVIRONMENT=development`. If an
account type is missing, `npm run db:demo-stats` creates demo data.

## Adding a page

Add a line to `pages.js`: a name, who to sign in as, the address, and
(for list-then-detail pages) what to tap.

The screenshots are also useful for the User Manual and the SDD.
