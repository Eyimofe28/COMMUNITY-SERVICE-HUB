// =============================================================================
// Compare two screenshot runs pixel by pixel (DEVELOPMENT ONLY)
// -----------------------------------------------------------------------------
//   npm run screenshots:compare -- before latest
// Lists each page/width whose screenshots differ, and saves a picture of the
// differences (changed pixels in red) to out/diff-<a>-<b>/. Useful to prove a
// change did not move anything on pages it should not affect.
//
// Expect small differences that are not real changes: the sign-in pages place
// their background circles at random, and Settings and the splash screen are
// animated.
// =============================================================================

const fs = require("fs");
const path = require("path");
const { PNG } = require("pngjs");
const pixelmatch = require("pixelmatch");

const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error("Usage: npm run screenshots:compare -- <run A> <run B>   (folders in tools/screenshots/out)");
  process.exit(1);
}
const OUT = path.join(__dirname, "out");
const DIFF = path.join(OUT, `diff-${a}-${b}`);
let changed = 0;

for (const width of fs.readdirSync(path.join(OUT, a))) {
  for (const file of fs.readdirSync(path.join(OUT, a, width))) {
    const other = path.join(OUT, b, width, file);
    if (!fs.existsSync(other)) continue;
    const A = PNG.sync.read(fs.readFileSync(path.join(OUT, a, width, file)));
    const B = PNG.sync.read(fs.readFileSync(other));
    const label = `${width}px ${file.replace(".png", "")}`.padEnd(36);
    if (A.width !== B.width || A.height !== B.height) {
      console.log(`${label} size changed ${A.width}x${A.height} -> ${B.width}x${B.height}`);
      changed++;
      continue;
    }
    const diff = new PNG({ width: A.width, height: A.height });
    const n = pixelmatch(A.data, B.data, diff.data, A.width, A.height, { threshold: 0.1 });
    if (n > 0) {
      fs.mkdirSync(path.join(DIFF, width), { recursive: true });
      fs.writeFileSync(path.join(DIFF, width, file), PNG.sync.write(diff));
      console.log(`${label} ${n} pixels differ`);
      changed++;
    }
  }
}
console.log(changed ? `\nDifference pictures saved to ${path.relative(process.cwd(), DIFF)}` : "\nAll matching screenshots are identical.");
