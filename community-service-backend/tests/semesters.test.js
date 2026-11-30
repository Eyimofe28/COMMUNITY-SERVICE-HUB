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
