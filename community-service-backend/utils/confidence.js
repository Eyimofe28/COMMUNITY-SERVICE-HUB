// =============================================================================
// Confidence intervals for the statistics dashboard (95%)
// -----------------------------------------------------------------------------
// Totals on the dashboard are exact counts (every registration, every hour), so
// they get no interval. Intervals are for figures read as a TENDENCY, where a
// small group can make a number look stronger than the evidence supports:
//
//   wilson(k, n)               a rate (k yes out of n). Wilson score interval:
//                              accurate for small n and at 0% / 100%, where the
//                              textbook p +/- z*sqrt(p(1-p)/n) breaks down.
//   newcombe(k1,n1, k2,n2)     the difference of two rates (this semester minus
//                              the previous one), Newcombe's hybrid score method
//                              built from the two Wilson intervals. If the
//                              interval excludes 0 the change is "significant".
//   bootstrap(...)             percentile bootstrap: resample STUDENTS with
//                              replacement B times, recompute, take the 2.5th and
//                              97.5th percentiles. Used where there is no simple
//                              formula - the median - or where records are not
//                              independent - the pooled rate (the same students
//                              attend many events, so students are resampled,
//                              not records). A fixed seed makes it repeatable.
//
// Rates are proportions 0..1 here; the controller converts to percentages.
// References: Wilson (1927); Newcombe (1998) "Two-sided confidence intervals
// for the single proportion" and "Interval estimation for the difference
// between independent proportions", Statistics in Medicine 17.
// =============================================================================

const Z = 1.959963984540054; // standard normal 97.5th percentile (95% two-sided)

// Wilson score interval for k successes out of n. null when n = 0.
function wilson(k, n, z = Z) {
    if (!n) return null;
    const p = k / n;
    const z2 = z * z;
    const denom = 1 + z2 / n;
    const center = (p + z2 / (2 * n)) / denom;
    const half = (z / denom) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
    // At k = 0 / k = n the limit is exactly 0 / 1 (avoids 0.9999999999999999)
    return {
        low: k === 0 ? 0 : Math.max(0, center - half),
        high: k === n ? 1 : Math.min(1, center + half),
    };
}

// Newcombe hybrid score interval for p1 - p2. null when either n is 0.
function newcombe(k1, n1, k2, n2, z = Z) {
    if (!n1 || !n2) return null;
    const p1 = k1 / n1;
    const p2 = k2 / n2;
    const a = wilson(k1, n1, z);
    const b = wilson(k2, n2, z);
    const diff = p1 - p2;
    const low = diff - Math.sqrt((p1 - a.low) ** 2 + (b.high - p2) ** 2);
    const high = diff + Math.sqrt((a.high - p1) ** 2 + (p2 - b.low) ** 2);
    return { diff, low, high, significant: low > 0 || high < 0 };
}

// Seeded random numbers (mulberry32) so a bootstrap gives the same answer every time
function seededRandom(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Percentile of a sorted array (linear interpolation)
function percentile(sorted, q) {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function median(values) {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Percentile bootstrap: items are resampled with replacement B times and
// statistic(sample) recomputed. Returns { low, high } or null for no items.
function bootstrap(items, statistic, { B = 2000, seed = 20261, level = 0.95 } = {}) {
    if (!items.length) return null;
    const random = seededRandom(seed);
    const n = items.length;
    const results = [];
    for (let b = 0; b < B; b++) {
        const sample = new Array(n);
        for (let i = 0; i < n; i++) sample[i] = items[Math.floor(random() * n)];
        const value = statistic(sample);
        if (value !== null && Number.isFinite(value)) results.push(value);
    }
    results.sort((x, y) => x - y);
    const tail = (1 - level) / 2;
    return { low: percentile(results, tail), high: percentile(results, 1 - tail) };
}

// Pooled rate for students [{ attended, recorded }]: sum attended / sum recorded
const pooledRate = (students) => {
    let a = 0;
    let r = 0;
    for (const s of students) {
        a += s.attended;
        r += s.recorded;
    }
    return r ? a / r : null;
};

module.exports = { Z, wilson, newcombe, bootstrap, median, percentile, pooledRate, seededRandom };
