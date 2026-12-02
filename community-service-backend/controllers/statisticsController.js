// =============================================================================
// Statistics dashboard (admins) - GET /api/admin/statistics?period=fall-2026|all
// -----------------------------------------------------------------------------
// Aggregated community service participation, per the requirements:
//   R2 totals      registrations, recorded attendees (marked attended) and
//                  verified service hours
//   R3 rate        attendance rate = attended / (attended + absent), only over
//                  opportunities whose attendance has been submitted; the
//                  overall rate is POOLED (sum attended / sum recorded)
//   R4 table       per opportunity: registrations, recorded, attended, rate, hours
//   R5 engagement  group figures only; any student group smaller than
//                  SMALL_GROUP (5) is reported as "<5" and its average/median
//                  are withheld, so no single student can be singled out.
//                  Verified hours credited by the office (V1) count here, by
//                  the date they were earned; everything about opportunities
//                  (totals, rates, the table, by type, the trend) leaves them out
//
// Confidence (95%, utils/confidence.js) - only on figures read as a tendency;
// totals are exact counts and get none:
//   rates per opportunity / type, share who met the requirement -> Wilson
//   pooled rate -> bootstrap resampling STUDENTS (they attend many events)
//   median hours -> bootstrap
//   change vs the previous semester -> Newcombe; "significant" if it excludes 0
// Groups under 5 get no interval (it would reveal their size).
//
// Scope of a period: APPROVED opportunities dated inside it (semester by the
// opportunity's date - utils/semesters.js). Cancelled ones are left out of
// totals and rates and only counted. "Met the requirement" compares each
// student's ALL-TIME hours with their OWN requirement (standard or confirmed
// transfer), whatever period is selected.
//
// Graduation cohorts (G1): students grouped by expected graduation term, from
// the current one on - how many, how many met their requirement, how many are
// at risk (utils/gradTerm.js). These count EVERY student in the group (not a
// sample), so they get no confidence range; groups under 5 show "<5" and hide
// their met / at-risk counts. Independent of the selected period.
// =============================================================================

const db = require("../config/db");
const { parsePeriod, previousPeriod, currentPeriod, periodOf, sortPeriodsNewestFirst, buildTerms, ALL_TIME } = require("../utils/semesters");
const { getRequiredHours, getSemesterBounds, getAtRiskLimit, requiredHoursFor } = require("../utils/settings");
const { gradTerm, riskOf, position, earliestTerm } = require("../utils/gradTerm");
const { wilson, newcombe, bootstrap, median: medianOf, pooledRate } = require("../utils/confidence");

const SMALL_GROUP = 5;

// A student count: exact when 0 or >= 5, otherwise "<5"
const protect = (n) => (n > 0 && n < SMALL_GROUP ? "<5" : n);

const num = (v) => (v === null || v === undefined ? 0 : Number(v));
const rate = (attended, recorded) => (recorded > 0 ? Math.round((attended / recorded) * 1000) / 10 : null);
const round1 = (x) => Math.round(x * 10) / 10;
// A 0..1 interval as percentages with one decimal, or null
const pct = (ci) => (ci ? { low: round1(ci.low * 100), high: round1(ci.high * 100) } : null);

// SQL condition + params for "opportunity dated inside the period" (or another
// date column, e.g. a credit's "Earned_On")
function periodFilter(period, alias, firstParam, column = "Date") {
    if (!period || period.key === "all") return { sql: "TRUE", params: [] };
    return {
        sql: `${alias}."${column}" BETWEEN $${firstParam}::date AND $${firstParam + 1}::date`,
        params: [period.start, period.end],
    };
}

// R2 + R3 totals for a period
async function totalsFor(period) {
    const f = periodFilter(period, "o", 1);
    const { rows } = await db.query(
        `SELECT
            COUNT(*) FILTER (WHERE o."Approval_Status" = 'Approved')::int AS opportunities,
            COUNT(*) FILTER (WHERE o."Approval_Status" = 'Cancelled')::int AS cancelled,
            COALESCE(SUM(r.n) FILTER (WHERE o."Approval_Status" = 'Approved'), 0)::int AS registrations,
            COALESCE(SUM(a.recorded) FILTER (WHERE o."Approval_Status" = 'Approved'), 0)::int AS recorded,
            COALESCE(SUM(a.attended) FILTER (WHERE o."Approval_Status" = 'Approved'), 0)::int AS attendees,
            COALESCE(SUM(a.hours) FILTER (WHERE o."Approval_Status" = 'Approved'), 0) AS hours,
            COUNT(*) FILTER (WHERE o."Approval_Status" = 'Approved' AND a.recorded > 0)::int AS "withAttendance"
         FROM opportunity o
         LEFT JOIN (SELECT "Opportunity_ID", COUNT(*) AS n FROM registration GROUP BY 1) r
                ON r."Opportunity_ID" = o."Opportunity_ID"
         LEFT JOIN (SELECT "Opportunity_ID",
                           COUNT(*) AS recorded,
                           COUNT(*) FILTER (WHERE "Attended") AS attended,
                           SUM("Hours_Earned") FILTER (WHERE "Attended") AS hours
                    FROM attendance GROUP BY 1) a
                ON a."Opportunity_ID" = o."Opportunity_ID"
         WHERE o."Approval_Status" IN ('Approved', 'Cancelled') AND ${f.sql}`,
        f.params
    );
    const t = rows[0];

    // Per student: records and attended in the period (for the pooled-rate bootstrap)
    const { rows: perStudent } = await db.query(
        `SELECT COUNT(*)::int AS recorded, COUNT(*) FILTER (WHERE a."Attended")::int AS attended
         FROM attendance a JOIN opportunity o ON o."Opportunity_ID" = a."Opportunity_ID"
         WHERE o."Approval_Status" = 'Approved' AND ${f.sql}
         GROUP BY a."Student_ID"`,
        f.params
    );
    const pooledCI = perStudent.length >= SMALL_GROUP ? pct(bootstrap(perStudent, pooledRate)) : null;

    return {
        opportunities: t.opportunities,
        opportunitiesWithAttendance: t.withAttendance,
        cancelled: t.cancelled,
        registrations: t.registrations,
        recordedAttendance: t.recorded,
        attendees: t.attendees,
        verifiedHours: num(t.hours),
        attendanceRate: rate(t.attendees, t.recorded), // pooled, percent with 1 decimal
        attendanceRateCI: pooledCI, // bootstrap over students; null under 5 students
    };
}

// R4: one row per approved opportunity in the period
async function opportunitiesFor(period) {
    const f = periodFilter(period, "o", 1);
    const { rows } = await db.query(
        `SELECT o."Opportunity_ID" AS id, o."Title" AS title, o."Type" AS type, o."Date" AS date,
                o."Person_In_Charge" AS "personInCharge", o."Capacity" AS capacity,
                COALESCE(r.n, 0)::int AS registrations,
                COALESCE(a.recorded, 0)::int AS "recordedAttendance",
                COALESCE(a.attended, 0)::int AS attendees,
                COALESCE(a.hours, 0) AS hours
         FROM opportunity o
         LEFT JOIN (SELECT "Opportunity_ID", COUNT(*) AS n FROM registration GROUP BY 1) r
                ON r."Opportunity_ID" = o."Opportunity_ID"
         LEFT JOIN (SELECT "Opportunity_ID",
                           COUNT(*) AS recorded,
                           COUNT(*) FILTER (WHERE "Attended") AS attended,
                           SUM("Hours_Earned") FILTER (WHERE "Attended") AS hours
                    FROM attendance GROUP BY 1) a
                ON a."Opportunity_ID" = o."Opportunity_ID"
         WHERE o."Approval_Status" = 'Approved' AND ${f.sql}
         ORDER BY o."Date" DESC, o."Start_Time" DESC`,
        f.params
    );
    return rows.map((r) => ({
        ...r,
        hours: num(r.hours),
        // null = attendance not submitted yet (not 0%)
        attendanceRate: rate(r.attendees, r.recordedAttendance),
        attendanceRateCI: pct(wilson(r.attendees, r.recordedAttendance)),
    }));
}

// Hours and attendees by opportunity type (bar chart)
async function byTypeFor(period) {
    const f = periodFilter(period, "o", 1);
    const { rows } = await db.query(
        `SELECT o."Type" AS type,
                COUNT(DISTINCT o."Opportunity_ID")::int AS opportunities,
                COUNT(a.*)::int AS recorded,
                COUNT(a.*) FILTER (WHERE a."Attended")::int AS attendees,
                COALESCE(SUM(a."Hours_Earned") FILTER (WHERE a."Attended"), 0) AS hours
         FROM opportunity o
         LEFT JOIN attendance a ON a."Opportunity_ID" = o."Opportunity_ID"
         WHERE o."Approval_Status" = 'Approved' AND ${f.sql}
         GROUP BY o."Type"
         ORDER BY hours DESC, o."Type"`,
        f.params
    );
    return rows.map((r) => ({
        type: r.type,
        opportunities: r.opportunities,
        attendees: r.attendees,
        hours: num(r.hours),
        attendanceRate: rate(r.attendees, r.recorded),
        attendanceRateCI: pct(wilson(r.attendees, r.recorded)),
    }));
}

// Verified hours over time: weekly inside a semester, monthly for all time
async function trendFor(period) {
    const unit = period.key === "all" ? "month" : "week";
    const f = periodFilter(period, "o", 1);
    const { rows } = await db.query(
        `SELECT to_char(date_trunc('${unit}', o."Date"), 'YYYY-MM-DD') AS start,
                COALESCE(SUM(a."Hours_Earned") FILTER (WHERE a."Attended"), 0) AS hours,
                COUNT(a.*) FILTER (WHERE a."Attended")::int AS attendees
         FROM opportunity o
         LEFT JOIN attendance a ON a."Opportunity_ID" = o."Opportunity_ID"
         WHERE o."Approval_Status" = 'Approved' AND ${f.sql}
         GROUP BY 1
         ORDER BY 1`,
        f.params
    );
    return { unit, points: rows.map((r) => ({ start: r.start, hours: num(r.hours), attendees: r.attendees })) };
}

// R5: student engagement - group figures only
async function engagementFor(period) {
    const req = await getRequiredHours();

    // Hours each student earned in the period: attended opportunities plus
    // office credits earned in it (only students with at least one of either).
    // Both filters use the same $1/$2, so one params list serves both.
    const f = periodFilter(period, "o", 1);
    const fc = periodFilter(period, "c", 1, "Earned_On");
    const { rows: active } = await db.query(
        `SELECT SUM(hours) AS hours FROM (
             SELECT a."Student_ID" AS student, a."Hours_Earned" AS hours
             FROM attendance a
             JOIN opportunity o ON o."Opportunity_ID" = a."Opportunity_ID"
             WHERE a."Attended" AND o."Approval_Status" = 'Approved' AND ${f.sql}
             UNION ALL
             SELECT c."Student_ID", c."Hours"
             FROM hour_credit c
             WHERE c."Removed_At" IS NULL AND ${fc.sql}
         ) earned
         GROUP BY student`,
        f.params
    );
    const hours = active.map((r) => num(r.hours)).sort((a, b) => a - b);
    const n = hours.length;
    const mean = n ? Math.round((hours.reduce((s, h) => s + h, 0) / n) * 10) / 10 : null;
    const median = n ? (n % 2 ? hours[(n - 1) / 2] : (hours[n / 2 - 1] + hours[n / 2]) / 2) : null;

    // All-time progress against each student's OWN requirement (approved accounts)
    const { rows: students } = await db.query(
        `SELECT s."Service_Hours_Total" AS total, s."Transfer_Status" AS status
         FROM student s JOIN users u ON u."User_ID" = s."User_ID"
         WHERE u."Account_Status" = 'approved'`
    );
    const buckets = { none: 0, under25: 0, under50: 0, under100: 0, met: 0 };
    const metBy = { standard: 0, transfer: 0 };
    const groupSize = { standard: 0, transfer: 0 };
    for (const s of students) {
        const group = s.status === "confirmed" ? "transfer" : "standard";
        const required = req[group];
        const total = num(s.total);
        const pct = (total / required) * 100;
        groupSize[group] += 1;
        if (total >= required) {
            buckets.met += 1;
            metBy[group] += 1;
        } else if (total <= 0) buckets.none += 1;
        else if (pct < 25) buckets.under25 += 1;
        else if (pct < 50) buckets.under50 += 1;
        else buckets.under100 += 1;
    }

    const small = n > 0 && n < SMALL_GROUP;
    const medianCI = n >= SMALL_GROUP ? bootstrap(hours, medianOf) : null;
    // Share who met their requirement, only when both counts are shown exactly
    const shareCI = (met, size) => (size >= SMALL_GROUP && (met === 0 || met >= SMALL_GROUP) ? pct(wilson(met, size)) : null);
    return {
        smallGroupThreshold: SMALL_GROUP,
        studentAccounts: protect(students.length),
        activeStudents: protect(n), // >= 1 attended opportunity or office credit in the period
        // Withheld for groups under 5: one student's average IS their hours
        meanHoursPerActiveStudent: small ? null : mean,
        medianHoursPerActiveStudent: small ? null : median,
        medianHoursCI: medianCI ? { low: round1(medianCI.low), high: round1(medianCI.high) } : null,
        noAttendanceYet: protect(buckets.none), // all time
        progress: {
            // share of their OWN requirement, all time
            none: protect(buckets.none),
            under25: protect(buckets.under25),
            under25to50: protect(buckets.under50),
            under50to100: protect(buckets.under100),
            met: protect(buckets.met),
        },
        metRequirement: {
            standard: protect(metBy.standard),
            standardStudents: protect(groupSize.standard),
            transfer: protect(metBy.transfer),
            transferStudents: protect(groupSize.transfer),
            standardShareCI: shareCI(metBy.standard, groupSize.standard),
            transferShareCI: shareCI(metBy.transfer, groupSize.transfer),
        },
        requirements: req,
    };
}

// Graduation cohorts: one row per expected term from the current one on, plus
// students with no term set and students whose term passed unmet
async function graduationCohorts(bounds) {
    const [req, limit] = await Promise.all([getRequiredHours(), getAtRiskLimit()]);
    const { rows } = await db.query(
        `SELECT s."Service_Hours_Total" AS total, s."Transfer_Status" AS status, s."Grad_Season" AS season, s."Grad_Year" AS year
         FROM student s JOIN users u ON u."User_ID" = s."User_ID"
         WHERE u."Account_Status" = 'approved'`
    );
    const from = earliestTerm(bounds);
    const fromPos = position(from.season.toLowerCase(), from.year);
    const groups = new Map();
    let notSet = 0;
    let termPassed = 0;
    for (const s of rows) {
        const term = gradTerm(s.season, s.year);
        if (!term) {
            notSet += 1;
            continue;
        }
        const hours = num(s.total);
        const required = requiredHoursFor(s.status, req);
        const risk = riskOf({ hours, required, term, limit, bounds });
        if (position(term.season.toLowerCase(), term.year) < fromPos) {
            if (risk.termPassed) termPassed += 1;
            continue;
        }
        const g = groups.get(term.key) || { ...term, students: 0, met: 0, atRisk: 0 };
        g.students += 1;
        if (hours >= required) g.met += 1;
        if (risk.atRisk) g.atRisk += 1;
        groups.set(term.key, g);
    }
    const cohorts = [...groups.values()]
        .sort((a, b) => position(a.season.toLowerCase(), a.year) - position(b.season.toLowerCase(), b.year))
        .map((g) => {
            const small = g.students < SMALL_GROUP;
            return {
                key: g.key,
                label: g.label,
                students: protect(g.students),
                // A group under 5 hides these too (they would identify students)
                met: small ? null : protect(g.met),
                atRisk: small ? null : protect(g.atRisk),
            };
        });
    return { cohorts, notSet: protect(notSet), termPassed: protect(termPassed), atRiskLimit: limit };
}

// The periods the dropdown offers: every semester with an opportunity, the
// current semester, newest first, then "All time"
async function availablePeriods(terms) {
    const { rows } = await db.query(
        `SELECT DISTINCT to_char("Date", 'YYYY-MM-DD') AS date FROM opportunity WHERE "Approval_Status" IN ('Approved', 'Cancelled')`
    );
    const current = currentPeriod(terms);
    const byKey = new Map([[current.key, current]]);
    for (const r of rows) {
        const p = periodOf(r.date, terms);
        byKey.set(p.key, p);
    }
    return [...sortPeriodsNewestFirst([...byKey.values()]), ALL_TIME].map((p) => ({ key: p.key, label: p.label }));
}

exports.getStatistics = async (req, res) => {
    try {
        // Semester months as set by the admin (Settings page)
        const bounds = await getSemesterBounds();
        const terms = buildTerms(bounds);
        const period = req.query.period ? parsePeriod(req.query.period, terms) : currentPeriod(terms);
        if (!period) {
            return res.status(400).json({ message: 'Period must be like "fall-2026", "spring-2027" or "all".' });
        }
        const previous = previousPeriod(period, terms);

        const [totals, previousTotals, opportunities, byType, trend, engagement, periods] = await Promise.all([
            totalsFor(period),
            previous ? totalsFor(previous) : null,
            opportunitiesFor(period),
            byTypeFor(period),
            trendFor(period),
            engagementFor(period),
            availablePeriods(terms),
        ]);
        const graduation = await graduationCohorts(bounds);

        // Attendance-rate change vs the previous semester, in percentage points
        const change = previousTotals
            ? newcombe(totals.attendees, totals.recordedAttendance, previousTotals.attendees, previousTotals.recordedAttendance)
            : null;
        const rateChange = change && {
            points: round1(change.diff * 100),
            low: round1(change.low * 100),
            high: round1(change.high * 100),
            significant: change.significant,
        };

        return res.status(200).json({
            period: { key: period.key, label: period.label, start: period.start, end: period.end },
            previous: previous ? { key: previous.key, label: previous.label, totals: previousTotals, rateChange } : null,
            periods,
            totals,
            opportunities,
            byType,
            trend,
            engagement,
            graduation,
        });
    } catch (error) {
        console.error("Statistics Error:", error);
        return res.status(500).json({ message: "Server error building the statistics." });
    }
};

// Exported for tests
exports.SMALL_GROUP = SMALL_GROUP;
