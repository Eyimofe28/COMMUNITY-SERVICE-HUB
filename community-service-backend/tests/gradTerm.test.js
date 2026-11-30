// =============================================================================
// Unit tests: expected graduation term rules and calculations (utils/gradTerm.js)
// -----------------------------------------------------------------------------
// Pure functions with fixed dates - no server or database needed.
// Default semester months: Spring Jan-May, Summer Jun-Jul, Fall Aug-Dec.
// =============================================================================

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { validateGradTerm, semestersLeft, riskOf, earliestTerm, gradTerm, studentTermOptions } = require("../utils/gradTerm");

const bounds = { springEndMonth: 5, summerEndMonth: 7 };
const FALL_2026 = "2026-11-30";
const SUMMER_2026 = "2026-06-15";
const SPRING_2026 = "2026-03-02";

describe("Graduation term rules", () => {
    test("students pick from the current semester up to 6 years ahead", () => {
        const opts = { bounds, today: FALL_2026 };
        assert.equal(validateGradTerm("Fall", 2026, opts), null);
        assert.equal(validateGradTerm("Spring", 2027, opts), null);
        assert.equal(validateGradTerm("Fall", 2032, opts), null);
        assert.match(validateGradTerm("Spring", 2026, opts), /Fall 2026 or later/);
        assert.match(validateGradTerm("Spring", 2033, opts), /at most 2032/);
    });

    test("in Summer the earliest choice is the coming Fall", () => {
        assert.equal(earliestTerm(bounds, SUMMER_2026).label, "Fall 2026");
        assert.match(validateGradTerm("Spring", 2026, { bounds, today: SUMMER_2026 }), /Fall 2026 or later/);
        assert.equal(earliestTerm(bounds, SPRING_2026).label, "Spring 2026");
    });

    test("admins may also pick a past term (corrections)", () => {
        assert.equal(validateGradTerm("Spring", 2025, { bounds, today: FALL_2026, admin: true }), null);
        assert.match(validateGradTerm("Spring", 1999, { bounds, today: FALL_2026, admin: true }), /2000 or later/);
    });

    test("only Spring / Fall and whole years; null + null clears it", () => {
        const opts = { bounds, today: FALL_2026 };
        assert.equal(validateGradTerm(null, null, opts), null);
        assert.match(validateGradTerm("Summer", 2027, opts), /Spring" or "Fall/);
        assert.match(validateGradTerm("Fall", 2027.5, opts), /whole number/);
        assert.match(validateGradTerm("Fall", undefined, opts), /whole number/);
        assert.match(validateGradTerm(null, 2027, opts), /Spring" or "Fall/);
    });

    test("the choices run from the earliest term to Fall six years ahead, and all validate", () => {
        const fall = studentTermOptions(bounds, FALL_2026).map((t) => t.label);
        assert.equal(fall[0], "Fall 2026");
        assert.equal(fall[fall.length - 1], "Fall 2032");
        assert.equal(fall.length, 13);
        assert.equal(studentTermOptions(bounds, SPRING_2026)[0].label, "Spring 2026");
        assert.equal(studentTermOptions(bounds, SUMMER_2026)[0].label, "Fall 2026");
        for (const t of studentTermOptions(bounds, SUMMER_2026)) {
            assert.equal(validateGradTerm(t.season, t.year, { bounds, today: SUMMER_2026 }), null, t.label);
        }
    });

    test("the earliest term follows the admin-set semester months", () => {
        // Spring Jan-Apr, Summer May-Jul: May 10 is already Summer
        assert.equal(earliestTerm({ springEndMonth: 4, summerEndMonth: 7 }, "2026-05-10").label, "Fall 2026");
        assert.equal(earliestTerm(bounds, "2026-05-10").label, "Spring 2026");
    });
});

describe("Semesters left", () => {
    test("counts Spring and Fall from the current semester through graduation", () => {
        const at = (season, year, extra = {}) => semestersLeft(gradTerm(season, year), { bounds, today: FALL_2026, ...extra });
        assert.deepEqual(at("Fall", 2026), { left: 1, passed: false });
        assert.deepEqual(at("Spring", 2027), { left: 2, passed: false });
        assert.deepEqual(at("Fall", 2027), { left: 3, passed: false });
        assert.deepEqual(at("Fall", 2027, { includeSummer: true }), { left: 4, passed: false });
    });

    test("a Summer now only counts when summers are included", () => {
        const fall = gradTerm("Fall", 2026);
        assert.equal(semestersLeft(fall, { bounds, today: SUMMER_2026 }).left, 1);
        assert.equal(semestersLeft(fall, { bounds, today: SUMMER_2026, includeSummer: true }).left, 2);
    });

    test("a term that has ended leaves 0 and is marked passed; no term gives null", () => {
        assert.deepEqual(semestersLeft(gradTerm("Spring", 2026), { bounds, today: FALL_2026 }), { left: 0, passed: true });
        assert.deepEqual(semestersLeft(null, { bounds, today: FALL_2026 }), { left: null, passed: false });
    });
});

describe("At risk", () => {
    const risk = (hours, season, year, limit = 30) =>
        riskOf({ hours, required: 60, term: gradTerm(season, year), limit, bounds, today: FALL_2026 });

    test("hours needed per semester = still needed / semesters left", () => {
        const r = risk(10, "Spring", 2027);
        assert.equal(r.remaining, 50);
        assert.equal(r.semestersLeft, 2);
        assert.equal(r.perSemester, 25);
        assert.equal(r.atRisk, false, "25 h per semester is within a 30 h limit");
        assert.equal(risk(10, "Spring", 2027, 20).atRisk, true, "25 h per semester is over a 20 h limit");
    });

    test("moving graduation earlier can make a student at risk", () => {
        assert.equal(risk(10, "Fall", 2027).atRisk, false); // 50 / 3 = 16.7
        assert.equal(risk(10, "Fall", 2026).atRisk, true); // 50 / 1 = 50
    });

    test("met, passed and unset terms are never at risk", () => {
        assert.equal(risk(60, "Fall", 2026).atRisk, false);
        const passed = risk(10, "Spring", 2026);
        assert.equal(passed.atRisk, false);
        assert.equal(passed.termPassed, true);
        assert.equal(risk(60, "Spring", 2026).termPassed, false, "met: nothing to flag");
        const unset = riskOf({ hours: 0, required: 60, term: null, limit: 30, bounds, today: FALL_2026 });
        assert.equal(unset.atRisk, false);
        assert.equal(unset.perSemester, null);
    });
});
