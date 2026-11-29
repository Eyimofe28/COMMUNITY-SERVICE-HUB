// Tests for the service hours maths (run: npm test in community-service-frontend)
import { planHours, sumHours, isValidPace, isValidSemesters } from "./serviceProgress";

describe("planHours", () => {
  test("worked example: 22.5 done, 3 semesters, 10 h per semester", () => {
    const plan = planHours({ completed: 22.5, semestersLeft: 3, hoursPerSemester: 10 });
    expect(plan).toMatchObject({
      remaining: 37.5,
      neededPerSemester: 12.5, // ceil(75 / 3) / 2
      projectedTotal: 52.5,    // 22.5 + 10 * 3
      onTrack: false,
      shortfall: 7.5,
      extra: 0,
      semestersAtPace: 4,      // ceil(37.5 / 10)
    });
  });

  test("needed per semester rounds UP to the next half hour", () => {
    // 37.5 over 4 semesters = 9.375 -> 9.5
    expect(planHours({ completed: 22.5, semestersLeft: 4, hoursPerSemester: 0 }).neededPerSemester).toBe(9.5);
    // 10 over 3 = 3.33 -> 3.5
    expect(planHours({ completed: 50, semestersLeft: 3, hoursPerSemester: 0 }).neededPerSemester).toBe(3.5);
    // exact division is not rounded: 40 over 4 = 10
    expect(planHours({ completed: 20, semestersLeft: 4, hoursPerSemester: 0 }).neededPerSemester).toBe(10);
  });

  test("following the needed pace always reaches the requirement", () => {
    for (let completed = 0; completed <= 60; completed += 0.5) {
      for (let s = 1; s <= 12; s++) {
        const { neededPerSemester } = planHours({ completed, semestersLeft: s, hoursPerSemester: 0 });
        const followed = planHours({ completed, semestersLeft: s, hoursPerSemester: neededPerSemester });
        expect(followed.onTrack).toBe(true);
        expect(followed.projectedTotal).toBeGreaterThanOrEqual(60);
      }
    }
  });

  test("on track with extra hours", () => {
    const plan = planHours({ completed: 40, semestersLeft: 2, hoursPerSemester: 12 });
    expect(plan).toMatchObject({ remaining: 20, onTrack: true, extra: 4, shortfall: 0, projectedTotal: 64, semestersAtPace: 2 });
  });

  test("requirement already met", () => {
    const plan = planHours({ completed: 63, semestersLeft: 2, hoursPerSemester: 5 });
    expect(plan).toMatchObject({ done: true, remaining: 0, neededPerSemester: 0, onTrack: true, semestersAtPace: 0 });
  });

  test("a pace of 0 never finishes", () => {
    const plan = planHours({ completed: 10, semestersLeft: 4, hoursPerSemester: 0 });
    expect(plan.semestersAtPace).toBeNull();
    expect(plan.shortfall).toBe(50);
  });

  test("upcoming hours count only when switched on", () => {
    const base = { completed: 30, upcoming: 6, semestersLeft: 2, hoursPerSemester: 10 };
    expect(planHours(base).remaining).toBe(30);
    expect(planHours({ ...base, includeUpcoming: true })).toMatchObject({ counted: 36, remaining: 24, neededPerSemester: 12 });
  });

  test("uses the student's own requirement (e.g. a confirmed transfer student's 40)", () => {
    // R = 40 - 22.5 = 17.5; n = ceil(35 / 3) / 2 = 6; P = 22.5 + 6 * 3 = 40.5; extra = 18 - 17.5 = 0.5
    const plan = planHours({ completed: 22.5, semestersLeft: 3, hoursPerSemester: 6, required: 40 });
    expect(plan).toMatchObject({ remaining: 17.5, neededPerSemester: 6, projectedTotal: 40.5, onTrack: true, extra: 0.5 });
    expect(planHours({ completed: 45, semestersLeft: 2, hoursPerSemester: 0, required: 40 }).done).toBe(true);
  });

  test("invalid inputs give no plan", () => {
    expect(planHours({ completed: 0, semestersLeft: 0, hoursPerSemester: 5 })).toBeNull();
    expect(planHours({ completed: 0, semestersLeft: 2.5, hoursPerSemester: 5 })).toBeNull();
    expect(planHours({ completed: 0, semestersLeft: 2, hoursPerSemester: 2.3 })).toBeNull();
    expect(planHours({ completed: 0, semestersLeft: 2, hoursPerSemester: "" })).toBeNull();
  });
});

describe("helpers", () => {
  test("sumHours adds API values without floating-point drift", () => {
    expect(sumHours(["2.50", "3.00", 0.5, null])).toBe(6);
    expect(sumHours(Array(10).fill("0.1"))).toBe(0); // 0.1 is not a half-hour value; rounds to 0
  });

  test("input checks", () => {
    expect(isValidSemesters(1)).toBe(true);
    expect(isValidSemesters(13)).toBe(false);
    expect(isValidPace(0)).toBe(true);
    expect(isValidPace(7.5)).toBe(true);
    expect(isValidPace(7.25)).toBe(false);
    expect(isValidPace(61)).toBe(false);
  });
});
