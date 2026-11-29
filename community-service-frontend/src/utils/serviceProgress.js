// =============================================================================
// Service hours maths - the Service Progress page and its hours planner
// -----------------------------------------------------------------------------
// Symbols (as shown to students under "How this is calculated"):
//   T  hours THIS student must complete: set by admins (standard or transfer)
//      and sent by GET /auth/me as requiredHours (REQUIRED_HOURS is only the
//      fallback while that loads)
//   C  hours completed (attendance recorded), plus upcoming hours U when the
//      student chooses to count opportunities they are registered for
//   S  semesters left (whole number, entered by the student)
//   h  hours the student can do per semester (entered, half-hour steps)
//
//   Remaining            R = max(0, T - C)
//   Needed per semester  n = ceil(2R / S) / 2     (rounded UP to a half hour,
//                                                   the step faculty record in)
//   Projected total      P = C + h*S
//   On track             h*S >= R
//   Shortfall / extra    R - h*S  /  h*S - R
//   Semesters at pace h  k = ceil(R / h)          (only when h > 0)
//
// All arithmetic is done in whole HALF-HOURS (x2) so values like 37.5 never
// pick up floating-point error (e.g. 0.1 + 0.2), then converted back.
// =============================================================================

// Fallback requirement (the standard default) until the student's own
// requirement has loaded from GET /auth/me
export const REQUIRED_HOURS = 60;

// Limits for the planner inputs
export const MAX_SEMESTERS = 12;
export const MAX_HOURS_PER_SEMESTER = 60;

const toHalves = (hours) => Math.round(Number(hours) * 2);
const fromHalves = (halves) => halves / 2;

// Sum of hours (strings or numbers from the API), e.g. Hours_Earned or Duration
export const sumHours = (values) => fromHalves(values.reduce((total, v) => total + toHalves(v || 0), 0));

// Is the input a valid number of semesters (1..MAX_SEMESTERS, whole)?
export const isValidSemesters = (s) => Number.isInteger(Number(s)) && Number(s) >= 1 && Number(s) <= MAX_SEMESTERS;

// Is the input a valid pace (0..MAX_HOURS_PER_SEMESTER, half-hour steps)?
export const isValidPace = (h) =>
  h !== "" && Number.isFinite(Number(h)) && Number(h) >= 0 && Number(h) <= MAX_HOURS_PER_SEMESTER && Number.isInteger(Number(h) * 2);

// The plan for a student. Returns null when the inputs are not valid yet.
//   completed       C (hours recorded)
//   upcoming        U (hours of registered, not-yet-recorded opportunities)
//   includeUpcoming whether U counts toward C
//   semestersLeft   S
//   hoursPerSemester h
export function planHours({ completed, upcoming = 0, includeUpcoming = false, semestersLeft, hoursPerSemester, required = REQUIRED_HOURS }) {
  if (!isValidSemesters(semestersLeft) || !isValidPace(hoursPerSemester)) return null;

  const S = Number(semestersLeft);
  const T2 = toHalves(required);
  const C2 = toHalves(completed) + (includeUpcoming ? toHalves(upcoming) : 0);
  const h2 = toHalves(hoursPerSemester);

  const R2 = Math.max(0, T2 - C2);                 // remaining
  const n2 = Math.ceil(R2 / S);                    // needed per semester (half-hours, rounded up)
  const planned2 = h2 * S;                         // what the pace adds by graduation
  const P2 = C2 + planned2;                        // projected total

  return {
    counted: fromHalves(C2),
    remaining: fromHalves(R2),
    done: R2 === 0,
    neededPerSemester: fromHalves(n2),
    planned: fromHalves(planned2),
    projectedTotal: fromHalves(P2),
    onTrack: planned2 >= R2,
    shortfall: fromHalves(Math.max(0, R2 - planned2)),
    extra: fromHalves(Math.max(0, planned2 - R2)),
    // Semesters needed at the chosen pace; null when the pace is 0 (never finishes)
    semestersAtPace: h2 > 0 ? Math.ceil(R2 / h2) : null,
  };
}
