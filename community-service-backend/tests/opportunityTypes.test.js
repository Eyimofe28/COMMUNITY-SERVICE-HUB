// Unit tests for utils/opportunityTypes.js (no server or database needed)
const { test } = require("node:test");
const assert = require("node:assert/strict");

const { suggestType, isValidType, TYPE_KEYS } = require("../utils/opportunityTypes");

test("suggests a type from keywords in the title", () => {
    const cases = {
        "Campus Cleanup Day": "environment",      // cleanup beats campus
        "Reading Buddies Tutoring": "tutoring",
        "Community Food Drive": "food",          // food beats community
        "Blood Drive": "health",                 // health beats food
        "Homecoming Usher Volunteers": "events",
        "Dorm Move-In Help": "campus",
        "Senior Center Visit": "outreach",
        "Clean Water Awareness Talk": "environment",
        "Board Game Night": "other",
    };
    for (const [title, expected] of Object.entries(cases)) {
        assert.equal(suggestType(title), expected, title);
    }
});

test("keywords only match at the start of a word", () => {
    assert.equal(suggestType("Team-building Workshop"), "other"); // "building" is not a campus keyword (too often team-building)
    assert.equal(suggestType("Unclean Spaces Survey"), "other");  // "clean" inside "unclean" does not count
});

test("only the listed type keys are valid", () => {
    assert.deepEqual(TYPE_KEYS, ["tutoring", "environment", "campus", "food", "health", "outreach", "events", "other"]);
    for (const key of TYPE_KEYS) assert.ok(isValidType(key));
    for (const bad of [undefined, null, "", "Tutoring", "gardening"]) assert.ok(!isValidType(bad));
});
