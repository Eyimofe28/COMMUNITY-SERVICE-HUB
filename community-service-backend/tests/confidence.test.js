// Unit tests for utils/confidence.js against published worked examples
// (Newcombe 1998, Statistics in Medicine 17: single proportion, Table II,
// Wilson score method; difference of proportions, hybrid score method 10)
const { test } = require("node:test");
const assert = require("node:assert/strict");

const { wilson, newcombe, bootstrap, median, pooledRate } = require("../utils/confidence");

const close = (actual, expected, tol, label) =>
    assert.ok(Math.abs(actual - expected) <= tol, `${label}: expected ${expected}, got ${actual.toFixed(4)}`);

test("Wilson interval matches Newcombe's single-proportion examples", () => {
    const cases = [
        [81, 263, 0.2553, 0.3662],
        [15, 148, 0.0624, 0.1605],
        [0, 20, 0.0, 0.1611],
        [1, 29, 0.0061, 0.1718],
    ];
    for (const [k, n, low, high] of cases) {
        const ci = wilson(k, n);
        close(ci.low, low, 0.00051, `${k}/${n} low`);
        close(ci.high, high, 0.00051, `${k}/${n} high`);
    }
});

test("Wilson stays inside 0-100% at the extremes, and is wide for small groups", () => {
    const none = wilson(0, 10);
    const all = wilson(10, 10);
    assert.equal(none.low, 0);
    assert.equal(all.high, 1);
    close(none.high, 0.2775, 0.0005, "0/10 high");
    close(all.low, 0.7225, 0.0005, "10/10 low");
    // 12 of 12 = 100%, but the evidence only supports roughly 76-100%
    close(wilson(12, 12).low, 0.7575, 0.0005, "12/12 low");
    assert.equal(wilson(0, 0), null);
});

test("Newcombe interval for a difference matches the published examples", () => {
    const cases = [
        [56, 70, 48, 80, 0.0524, 0.3339],
        [9, 10, 3, 10, 0.1705, 0.809],
        [5, 56, 0, 29, -0.0381, 0.1926],
    ];
    for (const [k1, n1, k2, n2, low, high] of cases) {
        const ci = newcombe(k1, n1, k2, n2);
        close(ci.low, low, 0.00051, `${k1}/${n1} - ${k2}/${n2} low`);
        close(ci.high, high, 0.00051, `${k1}/${n1} - ${k2}/${n2} high`);
    }
    assert.equal(newcombe(56, 70, 48, 80).significant, true);
    assert.equal(newcombe(5, 56, 0, 29).significant, false, "interval includes 0");
    assert.equal(newcombe(1, 2, 0, 0), null);
});

test("bootstrap is repeatable (fixed seed) and brackets the estimate", () => {
    const hours = [1, 2, 2, 3, 3, 3, 4, 5, 8, 21, 40];
    const a = bootstrap(hours, median);
    const b = bootstrap(hours, median);
    assert.deepEqual(a, b, "same input, same answer");
    assert.ok(a.low <= median(hours) && median(hours) <= a.high);
    // No spread -> no uncertainty
    assert.deepEqual(bootstrap([5, 5, 5, 5, 5], median), { low: 5, high: 5 });
    assert.equal(bootstrap([], median), null);
});

test("pooled-rate bootstrap resamples students, not records", () => {
    const students = [
        { attended: 9, recorded: 10 },
        { attended: 1, recorded: 1 },
        { attended: 0, recorded: 1 },
        { attended: 4, recorded: 5 },
        { attended: 6, recorded: 6 },
    ];
    const rate = pooledRate(students); // 20 / 23
    close(rate, 20 / 23, 1e-9, "pooled");
    const ci = bootstrap(students, pooledRate);
    assert.ok(ci.low < rate && rate < ci.high);
    assert.ok(ci.low >= 0 && ci.high <= 1);
});

test("median of an even and odd count", () => {
    assert.equal(median([1, 2, 3]), 2);
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(median([]), null);
});
