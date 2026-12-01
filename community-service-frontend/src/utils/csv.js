// =============================================================================
// CSV export helpers (admin pages)
//   downloadCsv("student-hours.csv", ["Name", "Hours"], [["Ava Brooks", 12.5], ...])
//   downloadCsv(file, header, rows, { before: [["Report title"], ["Generated ..."]], after: [[], ["Notes"]] })
//     - optional extra rows above the column headings and below the data
// Values with commas, quotes or line breaks are quoted; Excel opens the file
// directly (UTF-8 with a byte-order mark so names with accents stay intact).
// =============================================================================

// SECURITY (CSV / formula injection): a text cell starting with = + - @ tab or
// carriage return would run as a formula when the file is opened in Excel (e.g.
// a name typed as =HYPERLINK(...)). Those cells get a leading apostrophe, which
// Excel shows as plain text. Real numbers (12.5, -3) are left alone.
const neutralise = (s) => (/^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? `'${s}` : s);

const quote = (value) => {
  const s = neutralise(value === null || value === undefined ? "" : String(value));
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (header, rows, { before = [], after = [] } = {}) =>
  [...before, ...(before.length ? [[]] : []), header, ...rows, ...after].map((cols) => cols.map(quote).join(",")).join("\r\n");

export function downloadCsv(filename, header, rows, options) {
  const blob = new Blob(["﻿" + toCsv(header, rows, options)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
