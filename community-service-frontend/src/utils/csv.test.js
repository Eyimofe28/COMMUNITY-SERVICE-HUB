// Unit tests for the CSV export helper (npm test in community-service-frontend)
import { toCsv } from "./csv";

test("text that would run as an Excel formula is neutralised", () => {
  const csv = toCsv(["Name"], [["=HYPERLINK(\"http://x\")"], ["+1+1"], ["@SUM(A1)"], ["-cmd"]]);
  expect(csv.split("\r\n").slice(1)).toEqual(['"\'=HYPERLINK(""http://x"")"', "'+1+1", "'@SUM(A1)", "'-cmd"]);
});

test("numbers, plain text and empty cells are unchanged", () => {
  expect(toCsv(["A", "B", "C", "D"], [[-3, 12.5, "Ava Brooks", null]])).toBe("A,B,C,D\r\n-3,12.5,Ava Brooks,");
});

test("commas, quotes and line breaks are quoted; title rows come first", () => {
  expect(toCsv(["Title"], [['Cleanup, "Fall"']], { before: [["Report"]] })).toBe('Report\r\n\r\nTitle\r\n"Cleanup, ""Fall"""');
});
