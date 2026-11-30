// Unit tests for utils/semesters.js (no server or database needed)
const { test } = require("node:test");
const assert = require("node:assert/strict");

const { parsePeriod, periodOf, previousPeriod, sortPeriodsNewestFirst } = require("../utils/semesters");

test("parses semester keys into date ranges", () => {
    assert.deepEqual(parsePeriod("fall-2026"), {
        key: "fall-2026", label: "Fall 2026", term: "fall", year: 2026, start: "2026-08-01", end: "2026-12-31",
    });
    assert.equal(parsePeriod("spring-2027").start, "2027-01-01");
    assert.equal(parsePeriod("spring-2027").end, "2027-05-31");
    assert.equal(parsePeriod("summer-2027").end, "2027-07-31");
    assert.equal(parsePeriod("all").key, "all");
    for (const bad of ["", "winter-2026", "fall-26", "fall-1999", "FALL-2026", undefined]) {
        assert.equal(parsePeriod(bad), null, String(bad));
    }
});

test("finds the semester a date falls in, including the boundaries", () => {
    assert.equal(periodOf("2026-05-31").key, "spring-2026");
    assert.equal(periodOf("2026-06-01").key, "summer-2026");
    assert.equal(periodOf("2026-07-31").key, "summer-2026");
    assert.equal(periodOf("2026-08-01").key, "fall-2026");
    assert.equal(periodOf("2026-12-31").key, "fall-2026");
    assert.equal(periodOf("2027-01-01").key, "spring-2027");
});

test("the previous semester wraps across years; all time has none", () => {
    assert.equal(previousPeriod(parsePeriod("fall-2026")).key, "summer-2026");
    assert.equal(previousPeriod(parsePeriod("summer-2026")).key, "spring-2026");
    assert.equal(previousPeriod(parsePeriod("spring-2026")).key, "fall-2025");
    assert.equal(previousPeriod(parsePeriod("all")), null);
});

test("sorts semesters newest first", () => {
    const keys = sortPeriodsNewestFirst(["spring-2026", "fall-2025", "fall-2026", "summer-2026"].map(parsePeriod)).map((p) => p.key);
    assert.deepEqual(keys, ["fall-2026", "summer-2026", "spring-2026", "fall-2025"]);
});

test("admin-set months: the year splits at the chosen boundaries with no gaps", () => {
    const { buildTerms, isValidBounds } = require("../utils/semesters");
    // Spring Jan-Apr, Summer May-Jul, Fall Aug-Dec
    const terms = buildTerms({ springEndMonth: 4, summerEndMonth: 7 });
    assert.equal(periodOf("2026-04-30", terms).key, "spring-2026");
    assert.equal(periodOf("2026-05-01", terms).key, "summer-2026");
    assert.equal(parsePeriod("spring-2026", terms).end, "2026-04-30");
    assert.equal(parsePeriod("summer-2026", terms).start, "2026-05-01");
    // Every month belongs to exactly one term
    for (let m = 1; m <= 12; m++) {
        assert.equal(terms.filter((t) => m >= t.startMonth && m <= t.endMonth).length, 1, `month ${m}`);
    }
    // Spring ending in February: the 29th only in leap years
    const feb = buildTerms({ springEndMonth: 2, summerEndMonth: 7 });
    assert.equal(parsePeriod("spring-2027", feb).end, "2027-02-28");
    assert.equal(parsePeriod("spring-2028", feb).end, "2028-02-29");
    // Each term needs at least one month
    for (const bad of [{ springEndMonth: 7, summerEndMonth: 7 }, { springEndMonth: 0, summerEndMonth: 5 }, { springEndMonth: 5, summerEndMonth: 12 }, { springEndMonth: "5", summerEndMonth: 7 }]) {
        assert.equal(isValidBounds(bad), false, JSON.stringify(bad));
    }
});
